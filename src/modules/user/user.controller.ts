import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  getCurrentUser,
  listUsers,
  promoteUserToSeller,
  reviewPendingSeller,
  setUserBanned,
  updateCurrentUser,
} from "./user.service.js";

function currentUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

function routeParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string") throw new HttpError(400, "Invalid resource ID");
  return value;
}

export async function getMe(req: Request, res: Response): Promise<void> {
  try {
    res.json({ success: true, user: await getCurrentUser(req.database, currentUserId(req)) });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch user profile");
  }
}

export async function patchMe(req: Request, res: Response): Promise<void> {
  try {
    res.json({
      success: true,
      user: await updateCurrentUser(req.database, currentUserId(req), req.body ?? {}),
    });
  } catch (error) {
    sendControllerError(res, error, "Failed to update user profile");
  }
}

export async function getUsers(req: Request, res: Response): Promise<void> {
  try {
    res.json({
      success: true,
      users: await listUsers(
        req.database,
        req.query.search,
        req.query.role,
        req.query.sellerStatus,
      ),
    });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch users");
  }
}

export async function banUser(req: Request, res: Response): Promise<void> {
  try {
    await setUserBanned(
      req.database,
      routeParam(req, "id"),
      req.body?.isBanned,
      currentUserId(req),
    );
    res.json({ success: true, message: "User status updated" });
  } catch (error) {
    sendControllerError(res, error, "Failed to update user status");
  }
}

export async function promoteSeller(req: Request, res: Response): Promise<void> {
  try {
    await promoteUserToSeller(req.database, routeParam(req, "id"));
    res.json({ success: true, message: "Seller application is pending approval" });
  } catch (error) {
    sendControllerError(res, error, "Failed to promote user");
  }
}

export async function reviewSellerAccount(req: Request, res: Response): Promise<void> {
  try {
    await reviewPendingSeller(
      req.database,
      routeParam(req, "id"),
      req.body?.status,
      currentUserId(req),
      req.body?.rejectionReason,
    );
    res.json({ success: true, message: "Seller account reviewed" });
  } catch (error) {
    sendControllerError(res, error, "Failed to review seller account");
  }
}
