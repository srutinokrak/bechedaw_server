import type { Db, Filter, UpdateFilter } from "mongodb";
import { getMongoClient } from "../../config/db.js";
import { escapeRegex, HttpError } from "../shared/http.js";
import { sellerApplicationsModule } from "../sellerApplications/sellerApplications.module.js";
import type { User } from "./model.js";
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
  const requestedFields: string[] = [...editableProfileFields];
  if (input.businessName !== undefined || input.businessDescription !== undefined) {
    const account = await userModule.collection(db).findOne(userIdFilter(userId), {
      projection: { role: 1, sellerStatus: 1 },
    });
    if (!account) throw new HttpError(404, "User profile not found");
    if (account.role !== "seller" || account.sellerStatus !== "approved") {
      throw new HttpError(403, "Approved seller access required");
    }
    requestedFields.push("businessName", "businessDescription");
  }

  for (const field of requestedFields) {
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

export async function listUsers(
  db: Db,
  search: unknown,
  role: unknown,
  sellerStatus: unknown,
) {
  if (search !== undefined && typeof search !== "string") {
    throw new HttpError(400, "Search must be a string");
  }
  if (role !== undefined && role !== "admin" && role !== "user" && role !== "seller") {
    throw new HttpError(400, "Invalid user role");
  }
  if (
    sellerStatus !== undefined &&
    sellerStatus !== "pending" &&
    sellerStatus !== "approved" &&
    sellerStatus !== "rejected"
  ) {
    throw new HttpError(400, "Invalid seller status");
  }
  const searchText = typeof search === "string" ? search.trim() : "";
  const safeSearch = escapeRegex(searchText);
  const filter: Filter<User> = {};
  if (searchText) {
    filter.$or = [
      { name: { $regex: safeSearch, $options: "i" } },
      { email: { $regex: safeSearch, $options: "i" } },
    ];
  }
  if (role !== undefined) filter.role = role;
  if (sellerStatus !== undefined) filter.sellerStatus = sellerStatus;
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

export async function reviewPendingSeller(
  db: Db,
  userId: string,
  status: unknown,
  adminId: string,
  rejectionReason: unknown,
): Promise<void> {
  if (status !== "approved" && status !== "rejected") {
    throw new HttpError(400, "Status must be approved or rejected");
  }
  if (rejectionReason !== undefined && typeof rejectionReason !== "string") {
    throw new HttpError(400, "Rejection reason must be a string");
  }

  const session = getMongoClient().startSession();
  try {
    await session.withTransaction(async () => {
      const users = userModule.collection(db);
      const user = await users.findOne(userIdFilter(userId), { session });
      if (!user) throw new HttpError(404, "Seller account not found");
      if (user.role !== "seller" || user.sellerStatus !== "pending") {
        throw new HttpError(409, "Only pending seller accounts can be reviewed");
      }

      const reviewedAt = new Date();
      const userUpdate: UpdateFilter<User> = status === "approved"
        ? {
            $set: { role: "seller" as const, sellerStatus: "approved" as const, updatedAt: reviewedAt },
          }
        : {
            $set: { role: "user" as const, updatedAt: reviewedAt },
            $unset: { sellerStatus: "" as const },
          };
      const result = await users.updateOne(
        { ...userIdFilter(userId), role: "seller", sellerStatus: "pending" },
        userUpdate,
        { session },
      );
      if (!result.modifiedCount) {
        throw new HttpError(409, "Seller account changed while it was being reviewed");
      }

      const reason = typeof rejectionReason === "string" ? rejectionReason.trim() : "";
      await sellerApplicationsModule.collection(db).updateMany(
        { userId, status: "pending" },
        {
          $set: {
            status,
            reviewedBy: adminId,
            reviewedAt,
            ...(status === "rejected" && reason ? { rejectionReason: reason } : {}),
          },
        },
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
}
