import type { ObjectId } from "mongodb";

export interface Listing {
  _id?: ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: string;
  condition: "new" | "like-new" | "used" | "refurbished";
  location: string;
  sellerId: string;
  status: "pending" | "approved" | "rejected" | "sold" | "active";
  isActive?: boolean;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}