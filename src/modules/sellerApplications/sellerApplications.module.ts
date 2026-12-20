import type { Db } from "mongodb";
import type { SellerApplication } from "./model.js";

export const sellerApplicationsModule = {
  collectionName: "sellerApplications",
  collection(db: Db) {
    return db.collection<SellerApplication>(this.collectionName);
  },
};
