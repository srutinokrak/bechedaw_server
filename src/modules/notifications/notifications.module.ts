import type { Db } from "mongodb";
import type { Notification } from "./notifications.service.js";

export * from "./notifications.service.js";
export * from "./notifications.route.js";

export const notificationsModule = {
  collectionName: "notifications",

  collection(db: Db) {
    return db.collection<Notification>("notifications");
  },
};

// Define the Notification type inline for module exports
export type { Notification, NotificationType, NotificationPriority, InsertNotification } from "./notifications.service.js";