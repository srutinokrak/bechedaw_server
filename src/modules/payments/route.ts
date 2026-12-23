import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getAdminPayments,
  getMyPayments,
  postAdminRefund,
  postCheckout,
  postStripeWebhook,
} from "./payments.controller.js";

const router = Router();

router.post("/webhook", postStripeWebhook);
router.post("/checkout", verifyToken, verifyBuyer, postCheckout);
router.get("/mine", verifyToken, getMyPayments);
router.get("/admin", verifyToken, verifyAdmin, getAdminPayments);
router.post("/admin/:orderId/refund", verifyToken, verifyAdmin, postAdminRefund);

export default router;
