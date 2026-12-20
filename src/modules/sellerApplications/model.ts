import type { ObjectId } from "mongodb";

export interface SellerApplication {
  _id?: ObjectId;
  userId: string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
}