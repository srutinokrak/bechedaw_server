import type { Db } from "mongodb";
import type { Payment } from "./model.js";

export const paymentsModule = {
  collectionName: "payments",
  collection(db: Db) {
    return db.collection<Payment>(this.collectionName);
  },
};
