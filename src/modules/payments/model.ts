export interface Payment {
  _id: string;
  orderId: string;
  transactionId: string;
  amount: number;
  method: string;
  status: "pending" | "paid" | "failed" | "refunded";
  gatewayResponse?: any;
  createdAt: Date;
}