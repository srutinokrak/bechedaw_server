import type { Db } from "mongodb";
import type { Review } from "./model.js";

export const reviewsModule = {
  collectionName: "reviews",
  collection(db: Db) {
    return db.collection<Review>(this.collectionName);
  },
};
