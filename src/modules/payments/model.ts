import type { ObjectId } from "mongodb";

export interface Payment {
  _id?: ObjectId;
  orderId: string;
  transactionId: string;
  amount: number;
  method: string;
  status: "pending" | "paid" | "failed" | "refunded";
  paymentIntentId?: string;
  checkoutUrl?: string;
  gatewayResponse?: Record<string, unknown>;
  createdAt: Date;
}