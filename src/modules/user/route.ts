import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  banUser,
  getMe,
  getUsers,
  patchMe,
  promoteSeller,
  reviewSellerAccount,
} from "./user.controller.js";

const router = Router();

router.get("/", verifyToken, getMe);
router.get("/me", verifyToken, getMe);
router.patch("/me", verifyToken, patchMe);
router.get("/admin", verifyToken, verifyAdmin, getUsers);
router.patch("/admin/:id/ban", verifyToken, verifyAdmin, banUser);
router.patch("/admin/:id/promote-seller", verifyToken, verifyAdmin, promoteSeller);
router.patch("/admin/:id/seller-review", verifyToken, verifyAdmin, reviewSellerAccount);

export default router;
