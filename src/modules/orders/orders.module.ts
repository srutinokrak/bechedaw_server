import type { Db } from "mongodb";
import type { Order } from "./model.js";

export const ordersModule = {
  collectionName: "orders",
  collection(db: Db) {
    return db.collection<Order>(this.collectionName);
  },
};
