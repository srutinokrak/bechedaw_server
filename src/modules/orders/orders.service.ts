import type { Db, Filter } from "mongodb";
import { HttpError, parseObjectId } from "../shared/http.js";
import { listingsModule } from "../listings/listings.module.js";
import { ordersModule } from "./orders.module.js";
import type { Order } from "./model.js";

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `${field} is required`);
  }
  return value.trim();
}

export async function createOrder(
  db: Db,
  buyerId: string,
  input: Record<string, unknown>,
) {
  const listingObjectId = parseObjectId(input.listingId);
  const shippingAddress = requiredText(input.shippingAddress, "Shipping address");
  const listing = await listingsModule.collection(db).findOne({ _id: listingObjectId });
  if (!listing || listing.isActive === false || !["active", "approved"].includes(listing.status)) {
    throw new HttpError(404, "Listing is not available");
  }
  if (listing.sellerId === buyerId) {
    throw new HttpError(400, "You cannot order your own listing");
  }

  const orders = ordersModule.collection(db);
  const existing = await orders.findOne({
    buyerId,
    listingId: listingObjectId.toHexString(),
    status: { $in: ["pending", "confirmed", "shipped", "delivered"] },
  });
  if (existing) throw new HttpError(409, "You already have an order for this listing");

  const alreadyOrdered = await orders.findOne({
    listingId: listingObjectId.toHexString(),
    paymentStatus: "paid",
    status: { $ne: "cancelled" },
  });
  if (alreadyOrdered) throw new HttpError(409, "This listing has already been purchased");

  const now = new Date();
  const order = {
    buyerId,
    sellerId: listing.sellerId,
    listingId: listingObjectId.toHexString(),
    amount: listing.price,
    status: "pending" as const,
    paymentStatus: "unpaid" as const,
    shippingAddress,
    createdAt: now,
    updatedAt: now,
  };
  const result = await orders.insertOne(order);
  return { ...order, _id: result.insertedId };
}

export async function listBuyerOrders(db: Db, buyerId: string) {
  return ordersModule
    .collection(db)
    .find({ buyerId })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function listSellerOrders(db: Db, sellerId: string) {
  return ordersModule
    .collection(db)
    .find({ sellerId })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function listAllOrders(db: Db, status: unknown, paymentStatus: unknown) {
  const statuses: readonly Order["status"][] = [
    "pending",
    "confirmed",
    "shipped",
    "delivered",
    "cancelled",
    "refunded",
  ];
  const paymentStatuses: readonly Order["paymentStatus"][] = [
    "unpaid",
    "paid",
    "failed",
    "refunded",
  ];
  if (status !== undefined && (typeof status !== "string" || !statuses.includes(status as Order["status"]))) {
    throw new HttpError(400, "Invalid order status");
  }
  if (
    paymentStatus !== undefined &&
    (typeof paymentStatus !== "string" ||
      !paymentStatuses.includes(paymentStatus as Order["paymentStatus"]))
  ) {
    throw new HttpError(400, "Invalid payment status");
  }
  const filter: Filter<Order> = {};
  if (status !== undefined) filter.status = status as Order["status"];
  if (paymentStatus !== undefined) {
    filter.paymentStatus = paymentStatus as Order["paymentStatus"];
  }
  return ordersModule
    .collection(db)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();
}

export async function getOrderForUser(db: Db, orderId: unknown, userId: string, role?: string) {
  const _id = parseObjectId(orderId);
  const order = await ordersModule.collection(db).findOne({ _id });
  if (!order) throw new HttpError(404, "Order not found");
  if (role !== "admin" && order.buyerId !== userId && order.sellerId !== userId) {
    throw new HttpError(403, "You cannot access this order");
  }
  return order;
}

export async function cancelOrder(db: Db, orderId: unknown, buyerId: string) {
  const _id = parseObjectId(orderId);
  const result = await ordersModule.collection(db).updateOne(
    {
      _id,
      buyerId,
      status: "pending",
      paymentStatus: { $in: ["unpaid", "failed"] },
    },
    { $set: { status: "cancelled", updatedAt: new Date() } },
  );
  if (!result.modifiedCount) {
    throw new HttpError(409, "Only unpaid pending orders can be cancelled");
  }
}

export async function markOrderShipped(db: Db, orderId: unknown, sellerId: string) {
  const _id = parseObjectId(orderId);
  const result = await ordersModule.collection(db).updateOne(
    { _id, sellerId, status: "confirmed", paymentStatus: "paid" },
    { $set: { status: "shipped", updatedAt: new Date() } },
  );
  if (!result.modifiedCount) {
    throw new HttpError(409, "Only paid confirmed orders can be marked shipped");
  }
}

export async function markOrderDelivered(db: Db, orderId: unknown, buyerId: string) {
  const _id = parseObjectId(orderId);
  const result = await ordersModule.collection(db).updateOne(
    { _id, buyerId, status: "shipped", paymentStatus: "paid" },
    { $set: { status: "delivered", updatedAt: new Date() } },
  );
  if (!result.modifiedCount) {
    throw new HttpError(409, "Only shipped paid orders can be marked delivered");
  }
}
