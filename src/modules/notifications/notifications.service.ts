import type { ClientSession, Db, ObjectId } from "mongodb";
import { parseObjectId } from "../shared/http.js";

export type NotificationType = 
  | "seller_application_approved"
  | "seller_application_rejected"
  | "order_placed"
  | "payment_completed"
  | "payment_failed"
  | "payment_refunded"
  | "listing_approved"
  | "listing_rejected"
  | "order_shipped"
  | "order_delivered";

export type NotificationPriority = "low" | "medium" | "high";

export interface Notification {
  _id?: ObjectId;
  recipientId: string;  // userId or sellerId
  recipientRole: "user" | "seller" | "admin";
  type: NotificationType;
  title: string;
  message: string;
  relatedId?: string;   // orderId, listingId, applicationId etc.
  relatedType?: "order" | "listing" | "application" | "payment";
  isRead: boolean;
  createdAt: Date;
}

export type InsertNotification = Omit<Notification, "_id" | "isRead" | "createdAt">;

export async function createNotification(
  db: Db,
  notification: InsertNotification,
  session?: ClientSession,
): Promise<Notification> {
  const createdAt = new Date();
  const result = await db.collection<Notification>("notifications").insertOne({
    ...notification,
    isRead: false,
    createdAt,
  }, session ? { session } : {});
  return { ...notification, _id: result.insertedId, isRead: false, createdAt };
}

export async function getNotifications(
  db: Db,
  userId: string,
  role: "user" | "seller" | "admin",
  options: { isRead?: boolean; limit?: number; skip?: number } = {}
): Promise<Notification[]> {
  const { isRead, limit = 50, skip = 0 } = options;
  const filter = {
    recipientId: userId,
    recipientRole: role,
    ...(isRead === undefined ? {} : { isRead }),
  };
  return db
    .collection<Notification>("notifications")
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .skip(skip)
    .toArray();
}

export async function markNotificationRead(
  db: Db,
  notificationId: string,
  userId: string,
  role: "user" | "seller" | "admin"
): Promise<boolean> {
  const result = await db
    .collection<Notification>("notifications")
    .updateOne(
      { _id: parseObjectId(notificationId), recipientId: userId, recipientRole: role },
      { $set: { isRead: true } }
    );
  return result.modifiedCount > 0;
}

export async function markAllNotificationsRead(
  db: Db,
  userId: string,
  role: "user" | "seller" | "admin"
): Promise<boolean> {
  const result = await db
    .collection<Notification>("notifications")
    .updateMany(
      { recipientId: userId, recipientRole: role, isRead: false },
      { $set: { isRead: true } }
    );
  return result.modifiedCount > 0;
}

export async function getUnreadCount(
  db: Db,
  userId: string,
  role: "user" | "seller" | "admin"
): Promise<number> {
  return db
    .collection<Notification>("notifications")
    .countDocuments({ recipientId: userId, recipientRole: role, isRead: false });
}

export async function sendSellerApplicationNotification(
  db: Db,
  userId: string,
  sellerName: string,
  applicationStatus: "approved" | "rejected",
  applicationId: string,
  rejectionReason?: string,
  session?: ClientSession,
): Promise<Notification> {
  const statusText = applicationStatus === "approved" ? "approved" : "rejected";
  const title = applicationStatus === "approved" 
    ? "Seller Application Approved" 
    : "Seller Application Rejected";
  const message = applicationStatus === "approved"
    ? `Congratulations ${sellerName}, your seller application has been approved! You can now create listings and access the seller dashboard.`
    : rejectionReason && rejectionReason.trim()
      ? `Your seller application has been rejected. Reason: ${rejectionReason.trim()}. Please contact support for more details.`
      : `Your seller application has been rejected. Please contact support for more details.`;

  return createNotification(db, {
    recipientId: userId,
    recipientRole: applicationStatus === "approved" ? "seller" : "user",
    type:
      applicationStatus === "approved"
        ? "seller_application_approved"
        : "seller_application_rejected",
    title,
    message,
    relatedId: applicationId,
    relatedType: "application",
  }, session);
}

export async function sendOrderPlacedNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  listingTitle: string,
  session?: ClientSession
): Promise<Notification> {
  return createNotification(db, {
    recipientId: sellerId,
    recipientRole: "seller",
    type: "order_placed",
    title: "New Order Placed",
    message: `${listingTitle} has been purchased! Check your dashboard for order details.`,
    relatedId: orderId,
    relatedType: "order",
  }, session);
}

export async function sendPaymentCompletedNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  amount: number,
  buyerRole: "user" | "seller" = "user",
  session?: ClientSession
): Promise<Notification> {
  return createNotification(db, {
    recipientId: buyerId,
    recipientRole: buyerRole,
    type: "payment_completed",
    title: "Payment Completed",
    message: `Your payment of ৳${amount} was completed. Your order is confirmed.`,
    relatedId: orderId,
    relatedType: "order",
  }, session);
}

export async function sendListingApprovalNotification(
  db: Db,
  sellerId: string,
  listingId: string,
  status: "approved" | "rejected",
  listingTitle: string
): Promise<Notification> {
  const statusText = status === "approved" ? "approved" : "rejected";
  const title = status === "approved" 
    ? "Listing Approved" 
    : "Listing Rejected";
  const message = status === "approved"
    ? `Your listing "${listingTitle}" has been approved and is now visible to the community.`
    : `Your listing "${listingTitle}" has been rejected. Please review the guidelines and try again.`;

  return createNotification(db, {
    recipientId: sellerId,
    recipientRole: "seller",
    type: status === "approved" ? "listing_approved" : "listing_rejected",
    title,
    message,
    relatedId: listingId,
    relatedType: "listing",
  });
}

export async function sendOrderShippedNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  listingTitle: string
): Promise<Notification> {
  return createNotification(db, {
    recipientId: buyerId,
    recipientRole: "user",
    type: "order_shipped",
    title: "Order Shipped",
    message: `Your order for ${listingTitle} has been shipped. You can track it in your dashboard.`,
    relatedId: orderId,
    relatedType: "order",
  });
}

export async function sendOrderDeliveredNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  listingTitle: string
): Promise<Notification> {
  return createNotification(db, {
    recipientId: buyerId,
    recipientRole: "user",
    type: "order_delivered",
    title: "Order Delivered",
    message: `Your order for ${listingTitle} has been delivered. You can now leave a review.`,
    relatedId: orderId,
    relatedType: "order",
  });
}

export async function sendPaymentFailedNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  error?: string
): Promise<Notification> {
  const title = "Payment Failed";
  const message = error 
    ? `Payment failed: ${error}. Please try again or contact support.`
    : "Payment failed. Please check your payment details and try again.";

  return createNotification(db, {
    recipientId: buyerId,
    recipientRole: "user",
    type: "payment_failed",
    title,
    message,
    relatedId: orderId,
    relatedType: "order",
  });
}

export async function sendPaymentRefundedNotification(
  db: Db,
  buyerId: string,
  sellerId: string,
  orderId: string,
  amount: number
): Promise<Notification> {
  return createNotification(db, {
    recipientId: buyerId,
    recipientRole: "user",
    type: "payment_refunded",
    title: "Payment Refunded",
    message: `Payment of ৳${amount} has been refunded for your order.`,
    relatedId: orderId,
    relatedType: "order",
  });
}
