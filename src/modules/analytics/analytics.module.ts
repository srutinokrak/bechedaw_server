import type { Db } from "mongodb";
import type { User } from "../user/model.js";
import type { Listing } from "../listings/model.js";
import type { Order } from "../orders/model.js";
import type { SellerApplication } from "../sellerApplications/model.js";

export const analyticsModule = {
  users(db: Db) {
    return db.collection<User>("users");
  },
  listings(db: Db) {
    return db.collection<Listing>("listings");
  },
  orders(db: Db) {
    return db.collection<Order>("orders");
  },
  reviews(db: Db) {
    return db.collection("reviews");
  },
  sellerApplications(db: Db) {
    return db.collection<SellerApplication>("sellerApplications");
  },
};
