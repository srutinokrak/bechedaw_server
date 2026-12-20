import { Router } from "express";
import { verifyApprovedSeller } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getMyOrders,
  getOrder,
  getSales,
  patchCancelOrder,
  patchDeliverOrder,
  patchShipOrder,
  postOrder,
} from "./orders.controller.js";

const router = Router();

router.post("/", verifyToken, postOrder);
router.get("/mine", verifyToken, getMyOrders);
router.get("/sales", verifyToken, verifyApprovedSeller, getSales);
router.get("/:id", verifyToken, getOrder);
router.patch("/:id/cancel", verifyToken, patchCancelOrder);
router.patch("/:id/ship", verifyToken, verifyApprovedSeller, patchShipOrder);
router.patch("/:id/deliver", verifyToken, patchDeliverOrder);

export default router;
