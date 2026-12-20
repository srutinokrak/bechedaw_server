import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  applyToSell,
  getMySellerApplication,
  listSellerApplications,
  reviewSellerApplication,
} from "./sellerApplications.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

export async function postApplication(req: Request, res: Response): Promise<void> {
  try {
    const application = await applyToSell(req.database, requireUserId(req), req.body ?? {});
    res.status(201).json({ success: true, application });
  } catch (error) {
    sendControllerError(res, error, "Failed to submit seller application");
  }
}

export async function getMyApplication(req: Request, res: Response): Promise<void> {
  try {
    const application = await getMySellerApplication(req.database, requireUserId(req));
    res.json({ success: true, application });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch seller application");
  }
}

export async function getApplications(req: Request, res: Response): Promise<void> {
  try {
    const applications = await listSellerApplications(req.database, req.query.status);
    res.json({ success: true, applications });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch seller applications");
  }
}

export async function postReview(req: Request, res: Response): Promise<void> {
  try {
    await reviewSellerApplication(
      req.database,
      req.body?.applicationId,
      req.body?.status,
      requireUserId(req),
      req.body?.rejectionReason,
    );
    res.json({ success: true, message: "Seller application reviewed" });
  } catch (error) {
    sendControllerError(res, error, "Failed to review seller application");
  }
}
