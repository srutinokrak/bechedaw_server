import type { Db } from "mongodb";
import { HttpError, parseObjectId } from "../shared/http.js";
import { ordersModule } from "../orders/orders.module.js";
import { reviewsModule } from "./reviews.module.js";

export async function createReview(
  db: Db,
  reviewerId: string,
  input: Record<string, unknown>,
) {
  const orderObjectId = parseObjectId(input.orderId);
  if (typeof input.rating !== "number" || !Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new HttpError(400, "Rating must be a whole number from 1 to 5");
  }
  if (typeof input.comment !== "string" || !input.comment.trim()) {
    throw new HttpError(400, "Review comment is required");
  }
  const order = await ordersModule.collection(db).findOne({
    _id: orderObjectId,
    buyerId: reviewerId,
    status: "delivered",
    paymentStatus: "paid",
  });
  if (!order) throw new HttpError(409, "Only delivered paid orders can be reviewed");

  const collection = reviewsModule.collection(db);
  await collection.createIndex({ orderId: 1 }, { unique: true, name: "unique_review_per_order" });
  const review = {
    orderId: orderObjectId.toHexString(),
    reviewerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating: input.rating,
    comment: input.comment.trim(),
    createdAt: new Date(),
  };
  try {
    const result = await collection.insertOne(review);
    return { ...review, _id: result.insertedId };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new HttpError(409, "This order already has a review");
    }
    throw error;
  }
}

export async function listMyReviews(db: Db, reviewerId: string) {
  return reviewsModule
    .collection(db)
    .find({ reviewerId })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function listSellerReviews(db: Db, sellerId: string) {
  return reviewsModule
    .collection(db)
    .find({ sellerId })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function listAdminReviews(db: Db) {
  return reviewsModule
    .collection(db)
    .find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();
}

export async function deleteReview(db: Db, reviewId: unknown) {
  const _id = parseObjectId(reviewId);
  const result = await reviewsModule.collection(db).deleteOne({ _id });
  if (!result.deletedCount) throw new HttpError(404, "Review not found");
}
