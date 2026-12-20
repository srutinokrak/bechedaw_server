import type { Request, Response } from "express";
import { HttpError, sendControllerError } from "../shared/http.js";
import {
  cancelOrder,
  createOrder,
  getOrderForUser,
  listAllOrders,
  listBuyerOrders,
  listSellerOrders,
  markOrderDelivered,
  markOrderDeliveredBySeller,
  markOrderShipped,
} from "./orders.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new HttpError(401, "Authentication required");
  return userId;
}

export async function postOrder(req: Request, res: Response): Promise<void> {
  try {
    const order = await createOrder(req.database, requireUserId(req), req.body ?? {});
    res.status(201).json({ success: true, order });
  } catch (error) {
    sendControllerError(res, error, "Failed to create order");
  }
}

export async function getMyOrders(req: Request, res: Response): Promise<void> {
  try {
    const orders = await listBuyerOrders(req.database, requireUserId(req));
    res.json({ success: true, orders });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch orders");
  }
}

export async function getSales(req: Request, res: Response): Promise<void> {
  try {
    const orders = await listSellerOrders(req.database, requireUserId(req));
    res.json({ success: true, orders });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch seller orders");
  }
}

export async function getAdminOrders(req: Request, res: Response): Promise<void> {
  try {
    const orders = await listAllOrders(req.database, req.query);
    res.json({ success: true, orders });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch orders");
  }
}

export async function getOrder(req: Request, res: Response): Promise<void> {
  try {
    const order = await getOrderForUser(
      req.database,
      req.params.id,
      requireUserId(req),
      req.user?.role,
    );
    res.json({ success: true, order });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch order");
  }
}

export async function patchCancelOrder(req: Request, res: Response): Promise<void> {
  try {
    await cancelOrder(req.database, req.params.id, requireUserId(req));
    res.json({ success: true, message: "Order cancelled" });
  } catch (error) {
    sendControllerError(res, error, "Failed to cancel order");
  }
}

export async function patchShipOrder(req: Request, res: Response): Promise<void> {
  try {
    await markOrderShipped(req.database, req.params.id, requireUserId(req));
    res.json({ success: true, message: "Order marked as shipped" });
  } catch (error) {
    sendControllerError(res, error, "Failed to update order");
  }
}

export async function patchDeliverOrder(req: Request, res: Response): Promise<void> {
  try {
    await markOrderDelivered(req.database, req.params.id, requireUserId(req));
    res.json({ success: true, message: "Order marked as delivered" });
  } catch (error) {
    sendControllerError(res, error, "Failed to update order");
  }
}

export async function patchSellerDeliverOrder(req: Request, res: Response): Promise<void> {
  try {
    await markOrderDeliveredBySeller(req.database, req.params.id, requireUserId(req));
    res.json({ success: true, message: "Order marked as delivered" });
  } catch (error) {
    sendControllerError(res, error, "Failed to update order");
  }
}
