import type { Db, Filter } from "mongodb";
import { escapeRegex, HttpError, parseObjectId } from "../shared/http.js";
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
    .aggregate<{
      _id: unknown;
      buyerId: string;
      sellerId: string;
      listingId: string;
      amount: number;
      status: Order["status"];
      paymentStatus: Order["paymentStatus"];
      shippingAddress: string;
      createdAt: Date;
      updatedAt: Date;
      listing?: { title: string; images: string[] } | null;
      seller?: { name: string; email: string } | null;
    }>([
      { $match: { buyerId } },
      { $sort: { createdAt: -1 } },
      { $limit: 200 },
      {
        $lookup: {
          from: "listings",
          let: { listingId: "$listingId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
            { $project: { title: 1, images: 1 } },
          ],
          as: "listing",
        },
      },
      { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "users",
          let: { sellerId: "$sellerId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] } } },
            { $project: { name: 1, email: 1 } },
          ],
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
    ])
    .toArray();
}

export async function listSellerOrders(db: Db, sellerId: string) {
  return ordersModule
    .collection(db)
    .aggregate<{
      _id: unknown;
      buyerId: string;
      sellerId: string;
      listingId: string;
      amount: number;
      status: Order["status"];
      paymentStatus: Order["paymentStatus"];
      shippingAddress: string;
      createdAt: Date;
      updatedAt: Date;
      listing?: { title: string; images: string[] } | null;
      buyer?: { name: string; email: string } | null;
    }>([
      { $match: { sellerId } },
      { $sort: { createdAt: -1 } },
      { $limit: 200 },
      {
        $lookup: {
          from: "listings",
          let: { listingId: "$listingId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
            { $project: { title: 1, images: 1 } },
          ],
          as: "listing",
        },
      },
      { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "users",
          let: { buyerId: "$buyerId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] } } },
            { $project: { name: 1, email: 1 } },
          ],
          as: "buyer",
        },
      },
      { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
    ])
    .toArray();
}

export async function listAllOrders(db: Db, query: Record<string, unknown>) {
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
  const status = query.status;
  const paymentStatus = query.paymentStatus;
  const search = query.search;
  const startDate = query.startDate;
  const endDate = query.endDate;
  const buyerId = query.buyerId;
  const sellerId = query.sellerId;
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
  if (buyerId !== undefined) {
    if (typeof buyerId !== "string" || !buyerId.trim()) throw new HttpError(400, "Invalid buyer ID");
    filter.buyerId = buyerId.trim();
  }
  if (sellerId !== undefined) {
    if (typeof sellerId !== "string" || !sellerId.trim()) throw new HttpError(400, "Invalid seller ID");
    filter.sellerId = sellerId.trim();
  }
  if (startDate !== undefined || endDate !== undefined) {
    const dateRange: { $gte?: Date; $lt?: Date } = {};
    if (startDate !== undefined) {
      if (typeof startDate !== "string" || Number.isNaN(Date.parse(startDate))) {
        throw new HttpError(400, "Invalid order start date");
      }
      dateRange.$gte = new Date(startDate);
    }
    if (endDate !== undefined) {
      if (typeof endDate !== "string" || Number.isNaN(Date.parse(endDate))) {
        throw new HttpError(400, "Invalid order end date");
      }
      const exclusiveEnd = new Date(endDate);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      dateRange.$lt = exclusiveEnd;
    }
    filter.createdAt = dateRange;
  }
  if (search !== undefined && typeof search !== "string") {
    throw new HttpError(400, "Search must be a string");
  }
  const searchText = typeof search === "string" ? search.trim() : "";
  const searchRegex = escapeRegex(searchText);
  const pipeline: Record<string, unknown>[] = [
    { $match: filter },
    {
      $lookup: {
        from: "listings",
        let: { listingId: "$listingId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
          { $project: { title: 1 } },
        ],
        as: "listing",
      },
    },
    { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "users",
        let: { buyerId: "$buyerId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] } } },
          { $project: { name: 1, email: 1 } },
        ],
        as: "buyer",
      },
    },
    { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: "users",
        let: { sellerId: "$sellerId" },
        pipeline: [
          { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] } } },
          { $project: { name: 1, email: 1 } },
        ],
        as: "seller",
      },
    },
    { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
  ];
  if (searchText) {
    const searchConditions: Record<string, unknown>[] = [
      { "buyer.name": { $regex: searchRegex, $options: "i" } },
      { "buyer.email": { $regex: searchRegex, $options: "i" } },
      { "seller.name": { $regex: searchRegex, $options: "i" } },
      { "seller.email": { $regex: searchRegex, $options: "i" } },
      { "listing.title": { $regex: searchRegex, $options: "i" } },
      { listingId: { $regex: searchRegex, $options: "i" } },
    ];
    if (/^[a-f\d]{24}$/i.test(searchText)) {
      searchConditions.push({ _id: parseObjectId(searchText) });
    }
    pipeline.push({ $match: { $or: searchConditions } });
  }
  pipeline.push({ $sort: { createdAt: -1 } }, { $limit: 500 });
  return ordersModule
    .collection(db)
    .aggregate(pipeline)
    .toArray();
}

export async function getOrderForUser(db: Db, orderId: unknown, userId: string, role?: string) {
  const _id = parseObjectId(orderId);
  const order = await ordersModule.collection(db).findOne({ _id });
  if (!order) throw new HttpError(404, "Order not found");
  if (role !== "admin" && order.buyerId !== userId && order.sellerId !== userId) {
    throw new HttpError(403, "You cannot access this order");
  }
  const [details] = await ordersModule
    .collection(db)
    .aggregate([
      { $match: { _id } },
      {
        $lookup: {
          from: "listings",
          let: { listingId: "$listingId" },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
            {
              $project: {
                title: 1,
                description: 1,
                images: 1,
                price: 1,
                condition: 1,
                location: 1,
                categoryId: 1,
              },
            },
          ],
          as: "listing",
        },
      },
      { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
      ...(["buyer", "seller"] as const).map((party) => ({
        $lookup: {
          from: "users",
          let: { userId: `$${party}Id` },
          pipeline: [
            { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$userId"] } } },
            { $project: { name: 1, email: 1, profileImage: 1, businessName: 1 } },
          ],
          as: party,
        },
      })),
      { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
    ])
    .toArray();
  return details ?? order;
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

export async function markOrderDeliveredBySeller(db: Db, orderId: unknown, sellerId: string) {
  const _id = parseObjectId(orderId);
  const result = await ordersModule.collection(db).updateOne(
    { _id, sellerId, status: "shipped", paymentStatus: "paid" },
    { $set: { status: "delivered", updatedAt: new Date() } },
  );
  if (!result.modifiedCount) {
    throw new HttpError(409, "Only shipped paid orders for your sales can be marked delivered");
  }
}
