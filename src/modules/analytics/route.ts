import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyApprovedSeller } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyBuyer.js";
import {
  getAdminAnalytics,
  getBuyerAnalytics,
  getSellerAnalytics,
} from "./analytics.controller.js";

const router = Router();

router.get("/buyer", verifyToken, verifyBuyer, getBuyerAnalytics);
router.get("/seller", verifyToken, verifyApprovedSeller, getSellerAnalytics);
router.get("/admin", verifyToken, verifyAdmin, getAdminAnalytics);

export default router;
