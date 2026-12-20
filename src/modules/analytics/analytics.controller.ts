import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  getAdminDashboardAnalytics,
  getBuyerDashboardAnalytics,
  getSellerDashboardAnalytics,
} from "./analytics.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

export async function getBuyerAnalytics(req: Request, res: Response): Promise<void> {
  try {
    const analytics = await getBuyerDashboardAnalytics(req.database, requireUserId(req));
    res.json({ success: true, analytics });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch buyer dashboard statistics");
  }
}

export async function getSellerAnalytics(req: Request, res: Response): Promise<void> {
  try {
    const analytics = await getSellerDashboardAnalytics(req.database, requireUserId(req));
    res.json({ success: true, analytics });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch seller dashboard statistics");
  }
}

export async function getAdminAnalytics(req: Request, res: Response): Promise<void> {
  try {
    const analytics = await getAdminDashboardAnalytics(req.database);
    res.json({ success: true, analytics });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch admin dashboard statistics");
  }
}
