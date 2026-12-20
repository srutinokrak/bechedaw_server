import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  createCheckoutSession,
  listAllPayments,
  listPaymentsForUser,
  processStripeWebhook,
  refundOrderPayment,
} from "./payments.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

export async function postCheckout(req: Request, res: Response): Promise<void> {
  try {
    const checkout = await createCheckoutSession(
      req.database,
      requireUserId(req),
      req.body?.orderId,
    );
    res.status(201).json({ success: true, ...checkout });
  } catch (error) {
    sendControllerError(res, error, "Failed to start payment");
  }
}

export async function postStripeWebhook(req: Request, res: Response): Promise<void> {
  try {
    if (!Buffer.isBuffer(req.body)) {
      throw new HttpError(400, "Invalid payment webhook body");
    }
    await processStripeWebhook(
      req.database,
      req.body,
      req.header("stripe-signature"),
    );
    res.json({ received: true });
  } catch (error) {
    sendControllerError(res, error, "Failed to process payment notification");
  }
}

export async function getMyPayments(req: Request, res: Response): Promise<void> {
  try {
    const payments = await listPaymentsForUser(req.database, requireUserId(req));
    res.json({ success: true, payments });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch payment history");
  }
}

export async function getAdminPayments(req: Request, res: Response): Promise<void> {
  try {
    const payments = await listAllPayments(req.database);
    res.json({ success: true, payments });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch transactions");
  }
}

export async function postAdminRefund(req: Request, res: Response): Promise<void> {
  try {
    await refundOrderPayment(req.database, req.params.orderId);
    res.json({ success: true, message: "Refund completed" });
  } catch (error) {
    sendControllerError(res, error, "Failed to refund payment");
  }
}
