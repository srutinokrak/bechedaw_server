import { Router, type Request, type Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  createNotification,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getUnreadCount,
  sendSellerApplicationNotification,
  sendOrderPlacedNotification,
  sendPaymentCompletedNotification,
  sendListingApprovalNotification,
  sendOrderShippedNotification,
  sendOrderDeliveredNotification,
  sendPaymentFailedNotification,
  sendPaymentRefundedNotification,
} from "./notifications.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new Error("Authentication middleware did not attach a user");
  return userId;
}

// Get all notifications for the authenticated user
export async function getUserNotifications(req: Request, res: Response): Promise<void> {
  try {
    const userId = requireUserId(req);
    const role = req.user?.role;
    if (!role) throw new Error("Role not found in session");

    const { isRead, limit = 50, skip = 0 } = req.query;
    const notifications = await getNotifications(
      req.database,
      userId,
      role,
      {
        ...(isRead === "true" || isRead === "false"
          ? { isRead: isRead === "true" }
          : {}),
        limit: parseInt(String(limit), 10),
        skip: parseInt(String(skip), 10),
      },
    );

    const unreadCount = await getUnreadCount(req.database, userId, role);

    res.json({ 
      success: true, 
      notifications, 
      unreadCount 
    });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch notifications");
  }
}

// Mark a specific notification as read
export async function markNotificationAsRead(req: Request, res: Response): Promise<void> {
  try {
    const userId = requireUserId(req);
    const role = req.user?.role;
    if (!role) throw new Error("Role not found in session");

    const id = req.params.id;
    if (typeof id !== "string") throw new HttpError(400, "Invalid notification ID");
    const success = await markNotificationRead(req.database, id, userId, role);

    if (!success) {
      throw new HttpError(404, "Notification not found or not authorized");
    }

    res.json({ success: true, message: "Notification marked as read" });
  } catch (error: any) {
    if (error.message?.includes("Authentication middleware")) {
      sendControllerError(res, error, "Authentication required");
    } else {
      sendControllerError(res, error, error.message);
    }
  }
}

// Mark all notifications as read
export async function markAllNotificationsAsRead(req: Request, res: Response): Promise<void> {
  try {
    const userId = requireUserId(req);
    const role = req.user?.role;
    if (!role) throw new Error("Role not found in session");

    const success = await markAllNotificationsRead(req.database, userId, role);

    res.json({ 
      success: true, 
      message: success ? "All notifications marked as read" : "No unread notifications" 
    });
  } catch (error: any) {
    if (error.message?.includes("Authentication middleware")) {
      sendControllerError(res, error, "Authentication required");
    } else {
      sendControllerError(res, error, error.message);
    }
  }
}

// Send seller application notification (admin only)
export async function adminSendSellerApplicationNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { userId, sellerName, status, applicationId } = req.body;
    if (!userId || !sellerName || !status) {
      throw new Error("Missing required fields: userId, sellerName, status");
    }

    const notification = await sendSellerApplicationNotification(
      req.database,
      userId,
      sellerName,
      status as "approved" | "rejected",
      applicationId
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send order placed notification (auto-called when order created)
export async function adminSendOrderPlacedNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { buyerId, sellerId, orderId, listingTitle } = req.body;
    if (!buyerId || !sellerId || !orderId || !listingTitle) {
      throw new Error("Missing required fields: buyerId, sellerId, orderId, listingTitle");
    }

    const notification = await sendOrderPlacedNotification(
      req.database,
      buyerId,
      sellerId,
      orderId,
      listingTitle
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send payment completed notification
export async function adminSendPaymentCompletedNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { buyerId, sellerId, orderId, amount } = req.body;
    if (!buyerId || !sellerId || !orderId || !amount) {
      throw new Error("Missing required fields: buyerId, sellerId, orderId, amount");
    }

    const notification = await sendPaymentCompletedNotification(
      req.database,
      buyerId,
      sellerId,
      orderId,
      amount
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send listing approval/rejection notification
export async function adminSendListingApprovalNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { sellerId, listingId, status, listingTitle } = req.body;
    if (!sellerId || !listingId || !status || !listingTitle) {
      throw new Error("Missing required fields: sellerId, listingId, status, listingTitle");
    }

    const notification = await sendListingApprovalNotification(
      req.database,
      sellerId,
      listingId,
      status as "approved" | "rejected",
      listingTitle
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send order shipped notification (seller dashboard)
export async function sendOrderShippedToBuyerNotification(req: Request, res: Response): Promise<void> {
  try {
    const userId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "seller" && role !== "admin") throw new Error("Seller or Admin only");

    const { orderId, listingTitle } = req.body;
    if (!orderId || !listingTitle) {
      throw new Error("Missing required fields: orderId, listingTitle");
    }

    const notification = await sendOrderShippedNotification(
      req.database,
      userId,
      // sellerId will be inferred from order in real implementation
      userId,
      orderId,
      listingTitle
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send order delivered notification
export async function sendOrderDeliveredToBuyerNotification(req: Request, res: Response): Promise<void> {
  try {
    const userId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "seller" && role !== "admin") throw new Error("Seller or Admin only");

    const { orderId, listingTitle } = req.body;
    if (!orderId || !listingTitle) {
      throw new Error("Missing required fields: orderId, listingTitle");
    }

    const notification = await sendOrderDeliveredNotification(
      req.database,
      userId,
      // sellerId will be inferred from order in real implementation
      userId,
      orderId,
      listingTitle
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send payment failed notification
export async function adminSendPaymentFailedNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { buyerId, sellerId, orderId, error } = req.body;
    if (!buyerId || !sellerId || !orderId) {
      throw new Error("Missing required fields: buyerId, sellerId, orderId");
    }

    const notification = await sendPaymentFailedNotification(
      req.database,
      buyerId,
      sellerId,
      orderId,
      error
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

// Send payment refunded notification
export async function adminSendPaymentRefundedNotification(req: Request, res: Response): Promise<void> {
  try {
    const adminId = requireUserId(req);
    const role = req.user?.role;
    if (role !== "admin") throw new Error("Admin only");

    const { buyerId, sellerId, orderId, amount } = req.body;
    if (!buyerId || !sellerId || !orderId || !amount) {
      throw new Error("Missing required fields: buyerId, sellerId, orderId, amount");
    }

    const notification = await sendPaymentRefundedNotification(
      req.database,
      buyerId,
      sellerId,
      orderId,
      amount
    );

    res.status(201).json({ success: true, notification });
  } catch (error: any) {
    sendControllerError(res, error, error.message);
  }
}

const router = Router();

router.get("/", verifyToken, getUserNotifications);
router.patch("/:id/read", verifyToken, markNotificationAsRead);
router.patch("/read-all", verifyToken, markAllNotificationsAsRead);

export default router;