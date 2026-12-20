import type { Db } from "mongodb";
import type { Category } from "./model.js";

export const categoriesModule = {
  collectionName: "categories",
  collection(db: Db) {
    return db.collection<Category>(this.collectionName);
  },
};
