import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  createReview,
  deleteReview,
  listAdminReviews,
  listMyReviews,
  listSellerReviews,
} from "./reviews.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

export async function postReview(req: Request, res: Response): Promise<void> {
  try {
    const review = await createReview(req.database, requireUserId(req), req.body ?? {});
    res.status(201).json({ success: true, review });
  } catch (error) {
    sendControllerError(res, error, "Failed to submit review");
  }
}

export async function getMyReviews(req: Request, res: Response): Promise<void> {
  try {
    const reviews = await listMyReviews(req.database, requireUserId(req));
    res.json({ success: true, reviews });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch reviews");
  }
}

export async function getSellerReviews(req: Request, res: Response): Promise<void> {
  try {
    const sellerId = req.params.sellerId;
    if (typeof sellerId !== "string") throw new HttpError(400, "Invalid seller ID");
    const reviews = await listSellerReviews(req.database, sellerId);
    res.json({ success: true, reviews });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch seller reviews");
  }
}

export async function getReviewsForAdmin(req: Request, res: Response): Promise<void> {
  try {
    const reviews = await listAdminReviews(req.database);
    res.json({ success: true, reviews });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch reviews");
  }
}

export async function deleteReviewByAdmin(req: Request, res: Response): Promise<void> {
  try {
    await deleteReview(req.database, req.params.id);
    res.json({ success: true, message: "Review removed" });
  } catch (error) {
    sendControllerError(res, error, "Failed to remove review");
  }
}
