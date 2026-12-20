import type { ObjectId } from "mongodb";

export interface Review {
  _id?: ObjectId;
  orderId: string;
  reviewerId: string;
  sellerId: string;
  listingId: string;
  rating: number;
  comment: string;
  createdAt: Date;
}