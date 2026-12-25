import type { Db, Filter } from "mongodb";
import { getMongoClient } from "../../config/db.js";
import { HttpError, parseObjectId } from "../shared/http.js";
import { userIdFilter, userModule } from "../user/user.module.js";
import { sellerApplicationsModule } from "./sellerApplications.module.js";
import type { SellerApplication } from "./model.js";
import { sendSellerApplicationNotification } from "../notifications/notifications.service.js";

function requiredText(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new HttpError(400, `${field} is required`);
  }
  return value.trim();
}

export async function applyToSell(
  db: Db,
  userId: string,
  input: Record<string, unknown>,
) {
  const businessName = requiredText(input.businessName, "Business name");
  const businessDescription = requiredText(input.businessDescription, "Business description");
  const nidOrDocument = requiredText(input.nidOrDocument, "NID or document");
  const user = await userModule.collection(db).findOne(userIdFilter(userId));
  if (!user) throw new HttpError(404, "User account not found");
  if (user.isBanned) throw new HttpError(403, "This account cannot apply to become a seller");
  if (user.role !== "user") throw new HttpError(409, "Only buyer accounts can apply to become sellers");

  const collection = sellerApplicationsModule.collection(db);
  const pending = await collection.findOne({ userId, status: "pending" });
  if (pending) throw new HttpError(409, "You already have a pending seller application");

  const application: SellerApplication = {
    userId,
    businessName,
    businessDescription,
    nidOrDocument,
    status: "pending",
    createdAt: new Date(),
  };
  const result = await collection.insertOne(application);
  return { ...application, _id: result.insertedId };
}

export async function getMySellerApplication(db: Db, userId: string) {
  return sellerApplicationsModule
    .collection(db)
    .find({ userId })
    .sort({ createdAt: -1 })
    .limit(1)
    .next();
}

export async function listSellerApplications(db: Db, status: unknown) {
  if (status !== undefined && status !== "pending" && status !== "approved" && status !== "rejected") {
    throw new HttpError(400, "Invalid seller application status");
  }
  const filter: Filter<SellerApplication> = status
    ? { status: status as SellerApplication["status"] }
    : {};
  return sellerApplicationsModule
    .collection(db)
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();
}

export async function reviewSellerApplication(
  db: Db,
  applicationId: unknown,
  status: unknown,
  adminId: string,
  rejectionReason: unknown,
) {
  if (status !== "approved" && status !== "rejected") {
    throw new HttpError(400, "Status must be approved or rejected");
  }
  const reason = status === "rejected" ? requiredText(rejectionReason, "Rejection reason") : undefined;
  const _id = parseObjectId(applicationId);
  const collection = sellerApplicationsModule.collection(db);
  const users = userModule.collection(db);
  const session = getMongoClient().startSession();
  try {
    await session.withTransaction(async () => {
      const application = await collection.findOne({ _id }, { session });
      if (!application) throw new HttpError(404, "Seller application not found");
      if (application.status !== "pending") {
        throw new HttpError(409, "This seller application has already been reviewed");
      }

      const user = await users.findOne(userIdFilter(application.userId), { session });
      if (!user) throw new HttpError(404, "Applicant account not found");

      const update = await collection.updateOne(
        { _id, status: "pending" },
        {
          $set: {
            status,
            reviewedBy: adminId,
            reviewedAt: new Date(),
            ...(reason
              ? { rejectionReason: reason }
              : {}),
          },
        },
        { session },
      );
      if (!update.modifiedCount) {
        throw new HttpError(409, "This seller application has already been reviewed");
      }

      const userUpdate = await users.updateOne(
        userIdFilter(application.userId),
        status === "approved"
          ? {
              $set: {
                role: "seller",
                sellerStatus: "approved",
                businessName: application.businessName,
                businessDescription: application.businessDescription,
                updatedAt: new Date(),
              },
            }
          : {
              $set: { role: "user", updatedAt: new Date() },
              $unset: { sellerStatus: "" },
            },
        { session },
      );
      if (!userUpdate.modifiedCount) {
        throw new HttpError(409, "Applicant account changed during review");
      }
      await sendSellerApplicationNotification(
        db,
        application.userId,
        user.name || "User",
        status,
        String(_id),
        reason,
        session,
      );
    });
  } finally {
    await session.endSession();
  }

}
