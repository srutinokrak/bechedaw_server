import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getApplications,
  getMyApplication,
  postApplication,
  postReview,
} from "./sellerApplications.controller.js";

const router = Router();

router.post("/apply", verifyToken, postApplication);
router.get("/my-application", verifyToken, getMyApplication);
router.get("/all", verifyToken, verifyAdmin, getApplications);
router.post("/review", verifyToken, verifyAdmin, postReview);

export default router;
