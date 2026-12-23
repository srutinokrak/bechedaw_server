import { Router } from "express";
import { verifyAdmin, verifyApprovedSeller } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getMyOrders,
  getAdminOrders,
  getOrder,
  getSales,
  patchCancelOrder,
  patchDeliverOrder,
  patchSellerDeliverOrder,
  patchShipOrder,
  postOrder,
} from "./orders.controller.js";

const router = Router();

router.post("/", verifyToken, verifyBuyer, postOrder);
router.get("/mine", verifyToken, getMyOrders);
router.get("/sales", verifyToken, verifyApprovedSeller, getSales);
router.get("/admin", verifyToken, verifyAdmin, getAdminOrders);
router.get("/:id", verifyToken, getOrder);
router.patch("/:id/cancel", verifyToken, patchCancelOrder);
router.patch("/:id/ship", verifyToken, verifyApprovedSeller, patchShipOrder);
router.patch("/:id/seller-deliver", verifyToken, verifyApprovedSeller, patchSellerDeliverOrder);
router.patch("/:id/deliver", verifyToken, patchDeliverOrder);

export default router;
