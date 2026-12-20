import type { ObjectId } from "mongodb";

export interface Order {
  _id?: ObjectId;
  buyerId: string;
  sellerId: string;
  listingId: string;
  amount: number;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled" | "refunded";
  paymentStatus: "unpaid" | "paid" | "failed" | "refunded";
  shippingAddress: string;
  createdAt: Date;
  updatedAt: Date;
}