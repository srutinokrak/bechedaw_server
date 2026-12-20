import type { Db } from "mongodb";
import type { User } from "./model.js";

export const userModule = {
  collectionName: "users",
  collection(db: Db) {
    return db.collection<User>(this.collectionName);
  },
};
