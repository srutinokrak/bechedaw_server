import type { ObjectId } from "mongodb";

export interface User {
  _id?: string | ObjectId;
  name: string;
  email: string;
  password: string;
  profileImage?: string;
  phone?: string;
  address?: string;
  role: "admin" | "user" | "seller";
  sellerStatus?: "pending" | "approved" | "rejected";
  businessName?: string;
  businessDescription?: string;
  isBanned?: boolean;
  wishlist?: string[];
  createdAt: Date;
  updatedAt: Date;
}