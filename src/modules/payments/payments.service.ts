import Stripe from "stripe";
import type { Db } from "mongodb";
import { getMongoClient } from "../../config/db.js";
import { HttpError, parseObjectId } from "../shared/http.js";
import { listingsModule } from "../listings/listings.module.js";
import { ordersModule } from "../orders/orders.module.js";
import { paymentsModule } from "./payments.module.js";
import { sendOrderPlacedNotification, sendPaymentCompletedNotification } from "../notifications/notifications.service.js";
import { userIdFilter, userModule } from "../user/user.module.js";

function stripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey || secretKey.startsWith("replace-with-")) {
    throw new HttpError(503, "Payment service is not configured");
  }
  return new Stripe(secretKey);
}

function clientBaseUrl(): string {
  const configuredUrl = process.env.CLIENT_URL ?? process.env.CORS_ORIGIN?.split(",")[0];
  if (!configuredUrl) throw new HttpError(503, "Client URL is not configured");
  try {
    return new URL(configuredUrl.trim()).origin;
  } catch {
    throw new HttpError(503, "Client URL is not configured");
  }
}

async function ensurePaymentIndexes(db: Db): Promise<void> {
  await paymentsModule
    .collection(db)
    .createIndex({ transactionId: 1 }, { unique: true, name: "unique_payment_transaction" });
}

export async function createCheckoutSession(db: Db, buyerId: string, orderId: unknown) {
  const _id = parseObjectId(orderId);
  const order = await ordersModule.collection(db).findOne({ _id, buyerId });
  if (!order) throw new HttpError(404, "Order not found");
  if (order.status !== "pending" || order.paymentStatus !== "unpaid") {
    throw new HttpError(409, "This order is not available for payment");
  }

  const listing = await listingsModule.collection(db).findOne({
    _id: parseObjectId(order.listingId),
    isActive: { $ne: false },
    status: { $in: ["active", "approved"] },
  });
  if (!listing) throw new HttpError(409, "This listing is no longer available");

  const priorPayment = await paymentsModule.collection(db).findOne({
    orderId: _id.toHexString(),
    status: "paid",
  });
  if (priorPayment) throw new HttpError(409, "This order has already been paid");

  const stripe = stripeClient();
  const amountInMinorUnits = Math.round(order.amount * 100);
  if (!Number.isSafeInteger(amountInMinorUnits) || amountInMinorUnits < 50) {
    throw new HttpError(400, "Order amount is below the payment provider minimum");
  }
  await ensurePaymentIndexes(db);

  const baseUrl = clientBaseUrl();
  const checkout = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [
      {
        price_data: {
          currency: process.env.STRIPE_CURRENCY?.toLowerCase() || "bdt",
          product_data: { name: `Bechedaw order ${_id.toHexString()}` },
          unit_amount: amountInMinorUnits,
        },
        quantity: 1,
      },
    ],
    metadata: {
      orderId: _id.toHexString(),
      buyerId,
    },
    success_url: `${baseUrl}/dashboard/user/orders?payment=success`,
    cancel_url: `${baseUrl}/dashboard/user/orders?payment=cancelled`,
  });
  if (!checkout.url) throw new HttpError(502, "Payment provider did not return a checkout URL");

  await paymentsModule.collection(db).updateOne(
    { transactionId: checkout.id },
    {
      $setOnInsert: {
        orderId: _id.toHexString(),
        transactionId: checkout.id,
        amount: order.amount,
        method: "stripe",
        status: "pending",
        checkoutUrl: checkout.url,
        gatewayResponse: { checkoutSessionId: checkout.id },
        createdAt: new Date(),
      },
    },
    { upsert: true },
  );

  return { checkoutUrl: checkout.url, transactionId: checkout.id };
}

async function refundCapturedSession(
  stripe: Stripe,
  session: Stripe.Checkout.Session,
): Promise<void> {
  if (session.payment_status !== "paid") return;
  if (!session.payment_intent || typeof session.payment_intent !== "string") {
    throw new HttpError(409, "Payment cannot be automatically refunded; contact support");
  }
  await stripe.refunds.create(
    { payment_intent: session.payment_intent },
    { idempotencyKey: `bechedaw-refund-${session.id}` },
  );
}

export async function processStripeWebhook(db: Db, rawBody: Buffer, signature: string | undefined) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret || webhookSecret.startsWith("replace-with-")) {
    throw new HttpError(503, "Payment webhook is not configured");
  }
  if (!signature) throw new HttpError(400, "Missing payment signature");

  const stripe = stripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    throw new HttpError(400, "Invalid payment signature");
  }

  const session =
    event.data.object && "id" in event.data.object
      ? (event.data.object as Stripe.Checkout.Session)
      : undefined;
  if (!session) return;

  if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    await paymentsModule.collection(db).updateOne(
      { transactionId: session.id, status: "pending" },
      {
        $set: {
          status: "failed",
          gatewayResponse: { eventId: event.id, eventType: event.type },
        },
      },
    );
    return;
  }
  if (
    !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type) ||
    session.payment_status !== "paid"
  ) return;

  const orderId = session.metadata?.orderId;
  if (!orderId) throw new HttpError(400, "Payment session is missing its order reference");
  const _id = parseObjectId(orderId);
  const orders = ordersModule.collection(db);
  const payments = paymentsModule.collection(db);
  const mongoSession = getMongoClient().startSession();
  let disposition: "processed" | "idempotent" | "refund" = "refund";

  try {
    await mongoSession.withTransaction(async () => {
      const order = await orders.findOne({ _id }, { session: mongoSession });
      if (order?.paymentStatus === "paid") {
        const matchingPayment = await payments.findOne(
          { orderId: _id.toHexString(), transactionId: session.id, status: "paid" },
          { session: mongoSession },
        );
        disposition = matchingPayment ? "idempotent" : "refund";
        return;
      }

      if (
        !order ||
        order.buyerId !== session.metadata?.buyerId ||
        order.status !== "pending" ||
        order.paymentStatus !== "unpaid"
      ) {
        disposition = "refund";
        return;
      }
      if (
        session.amount_total !== Math.round(order.amount * 100) ||
        session.currency !== (process.env.STRIPE_CURRENCY?.toLowerCase() || "bdt")
      ) {
        disposition = "refund";
        return;
      }

      const listingId = parseObjectId(order.listingId);
      const listingUpdate = await listingsModule.collection(db).updateOne(
        {
          _id: listingId,
          isActive: { $ne: false },
          status: { $in: ["active", "approved"] },
        },
        { $set: { status: "sold", isActive: false, updatedAt: new Date() } },
        { session: mongoSession },
      );
      if (!listingUpdate.modifiedCount) {
        disposition = "refund";
        return;
      }

      const orderUpdate = await orders.updateOne(
        { _id, status: "pending", paymentStatus: "unpaid" },
        { $set: { status: "confirmed", paymentStatus: "paid", updatedAt: new Date() } },
        { session: mongoSession },
      );
      if (!orderUpdate.modifiedCount) {
        throw new Error("Order changed while processing payment");
      }

      await payments.updateOne(
        { transactionId: session.id },
        {
          $set: {
            orderId: _id.toHexString(),
            amount: order.amount,
            method: "stripe",
            status: "paid",
            ...(typeof session.payment_intent === "string"
              ? { paymentIntentId: session.payment_intent }
              : {}),
            gatewayResponse: { eventId: event.id, eventType: event.type },
          },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, session: mongoSession },
      );
      const buyer = await userModule.collection(db).findOne(userIdFilter(order.buyerId), {
        projection: { role: 1 }, session: mongoSession,
      });
      const listing = await listingsModule.collection(db).findOne({ _id: listingId }, {
        projection: { title: 1 }, session: mongoSession,
      });
      await sendPaymentCompletedNotification(
        db, order.buyerId, order.sellerId, _id.toHexString(), order.amount,
        buyer?.role === "seller" ? "seller" : "user", mongoSession,
      );
      await sendOrderPlacedNotification(
        db, order.buyerId, order.sellerId, _id.toHexString(), listing?.title ?? "Your listing", mongoSession,
      );
      disposition = "processed";
    });
  } finally {
    await mongoSession.endSession();
  }

  if (disposition === "refund") {
    await refundCapturedSession(stripe, session);
    await payments.updateOne(
      { transactionId: session.id },
      {
        $set: {
          orderId: _id.toHexString(),
          status: "refunded",
          method: "stripe",
          ...(typeof session.payment_intent === "string"
            ? { paymentIntentId: session.payment_intent }
            : {}),
          gatewayResponse: { eventId: event.id, eventType: event.type, reason: "order_unavailable" },
        },
        $setOnInsert: { amount: (session.amount_total ?? 0) / 100, createdAt: new Date() },
      },
      { upsert: true },
    );
    return;
  }
}

export async function listPaymentsForUser(db: Db, userId: string) {
  const orders = await ordersModule
    .collection(db)
    .find({ $or: [{ buyerId: userId }, { sellerId: userId }] }, { projection: { _id: 1 } })
    .toArray();
  const orderIds = orders.map((order) => order._id?.toHexString()).filter(Boolean) as string[];
  if (!orderIds.length) return [];
  return paymentsModule
    .collection(db)
    .find({ orderId: { $in: orderIds } })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function listAllPayments(db: Db) {
  const payments = await paymentsModule
    .collection(db)
    .find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();
  const orderIds = payments.map((payment) => parseObjectId(payment.orderId));
  const orders = orderIds.length
    ? await ordersModule
        .collection(db)
        .find({ _id: { $in: orderIds } })
        .toArray()
    : [];
  const orderById = new Map(
    orders.map((order) => [order._id?.toHexString() ?? "", order]),
  );
  return payments.map((payment) => {
    const order = orderById.get(payment.orderId);
    return {
      ...payment,
      buyerId: order?.buyerId ?? null,
      sellerId: order?.sellerId ?? null,
    };
  });
}

export async function refundOrderPayment(db: Db, orderId: unknown) {
  const _id = parseObjectId(orderId);
  const order = await ordersModule.collection(db).findOne({ _id });
  if (!order) throw new HttpError(404, "Order not found");
  if (order.paymentStatus === "refunded") return;
  if (order.paymentStatus !== "paid") {
    throw new HttpError(409, "Only paid orders can be refunded");
  }
  const payment = await paymentsModule.collection(db).findOne({
    orderId: _id.toHexString(),
    status: "paid",
  });
  if (!payment) throw new HttpError(409, "No refundable payment was found for this order");
  if (!payment.paymentIntentId) throw new HttpError(409, "Payment cannot be refunded automatically");

  const stripe = stripeClient();
  await stripe.refunds.create(
    { payment_intent: payment.paymentIntentId },
    { idempotencyKey: `bechedaw-admin-refund-${_id.toHexString()}` },
  );
  await paymentsModule.collection(db).updateOne(
    { _id: payment._id, status: "paid" },
    { $set: { status: "refunded", gatewayResponse: { refundRequestedAt: new Date() } } },
  );
  await ordersModule.collection(db).updateOne(
    { _id, paymentStatus: "paid" },
    { $set: { status: "refunded", paymentStatus: "refunded", updatedAt: new Date() } },
  );
}
