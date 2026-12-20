import type { Db } from "mongodb";
import { escapeRegex, HttpError } from "../shared/http.js";
import { userIdFilter, userModule } from "./user.module.js";

const editableProfileFields = ["name", "profileImage", "phone", "address"] as const;

export async function getCurrentUser(db: Db, userId: string) {
  const user = await userModule.collection(db).findOne(
    userIdFilter(userId),
    { projection: { password: 0 } },
  );
  if (!user) throw new HttpError(404, "User profile not found");
  return user;
}

export async function updateCurrentUser(
  db: Db,
  userId: string,
  input: Record<string, unknown>,
) {
  const updates: Record<string, string> = {};
  for (const field of editableProfileFields) {
    const value = input[field];
    if (value === undefined) continue;
    if (typeof value !== "string" || (field === "name" && !value.trim())) {
      throw new HttpError(400, `${field} must be a valid string`);
    }
    updates[field] = value.trim();
  }
  if (Object.keys(updates).length === 0) {
    throw new HttpError(400, "Provide at least one profile field to update");
  }

  const user = await userModule.collection(db).findOneAndUpdate(
    userIdFilter(userId),
    { $set: { ...updates, updatedAt: new Date() } },
    { returnDocument: "after", projection: { password: 0 } },
  );
  if (!user) throw new HttpError(404, "User profile not found");
  return user;
}

export async function listUsers(db: Db, search: unknown) {
  if (search !== undefined && typeof search !== "string") {
    throw new HttpError(400, "Search must be a string");
  }
  const searchText = typeof search === "string" ? search.trim() : "";
  const safeSearch = escapeRegex(searchText);
  const filter = searchText
    ? {
        $or: [
          { name: { $regex: safeSearch, $options: "i" } },
          { email: { $regex: safeSearch, $options: "i" } },
        ],
      }
    : {};
  return userModule
    .collection(db)
    .find(filter, { projection: { password: 0 } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
}

export async function setUserBanned(
  db: Db,
  userId: string,
  isBanned: unknown,
  adminId: string,
) {
  if (typeof isBanned !== "boolean") {
    throw new HttpError(400, "isBanned must be a boolean");
  }
  if (userId === adminId) throw new HttpError(409, "You cannot change your own account status");
  const target = await userModule.collection(db).findOne(userIdFilter(userId));
  if (!target) throw new HttpError(404, "User not found");
  if (target.role === "admin") throw new HttpError(409, "Admin accounts cannot be changed here");
  const result = await userModule.collection(db).updateOne(
    userIdFilter(userId),
    { $set: { isBanned, updatedAt: new Date() } },
  );
  if (!result.matchedCount) throw new HttpError(404, "User not found");
}

export async function promoteUserToSeller(db: Db, userId: string) {
  const target = await userModule.collection(db).findOne(userIdFilter(userId));
  if (!target) throw new HttpError(404, "User not found");
  if (target.isBanned) throw new HttpError(403, "Banned accounts cannot be promoted");
  const result = await userModule.collection(db).updateOne(
    { ...userIdFilter(userId), role: "user" },
    { $set: { role: "seller", sellerStatus: "pending", updatedAt: new Date() } },
  );
  if (!result.matchedCount) {
    throw new HttpError(409, "Only buyer accounts can be promoted");
  }
}
