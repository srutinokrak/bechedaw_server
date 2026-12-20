import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  deleteReviewByAdmin,
  getMyReviews,
  getReviewsForAdmin,
  getSellerReviews,
  postReview,
} from "./reviews.controller.js";

const router = Router();

router.post("/", verifyToken, postReview);
router.get("/mine", verifyToken, getMyReviews);
router.get("/seller/:sellerId", getSellerReviews);
router.get("/admin", verifyToken, verifyAdmin, getReviewsForAdmin);
router.delete("/admin/:id", verifyToken, verifyAdmin, deleteReviewByAdmin);

export default router;
