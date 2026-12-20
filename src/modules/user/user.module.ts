import { ObjectId, type Db, type Filter } from "mongodb";
import type { User } from "./model.js";

export const userModule = {
  collectionName: "users",
  collection(db: Db) {
    return db.collection<User>(this.collectionName);
  },
};

export function userIdFilter(id: string): Filter<User> {
  const ids: Array<string | ObjectId> = [id];
  if (/^[a-f\d]{24}$/i.test(id)) ids.push(new ObjectId(id));
  return { _id: { $in: ids } };
}
