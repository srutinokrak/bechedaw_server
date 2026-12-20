import type { Db } from "mongodb";
import type { Listing } from "./model.js";

export const listingsModule = {
  collectionName: "listings",
  collection(db: Db) {
    return db.collection<Listing>(this.collectionName);
  },
};
