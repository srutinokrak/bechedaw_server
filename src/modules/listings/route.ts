import { Router } from "express";
import { verifyAdmin, verifyApprovedSeller } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  approveListing,
  featureListing,
  getAdminListings,
  getListing,
  getListings,
  getMyListings,
  postListing,
  rejectListing,
  removeListingAsAdmin,
  removeMyListing,
  putListing,
} from "./listings.controller.js";

const router = Router();

router.get("/", getListings);
router.get("/mine", verifyToken, verifyApprovedSeller, getMyListings);
router.get("/admin", verifyToken, verifyAdmin, getAdminListings);
router.post("/", verifyToken, verifyApprovedSeller, postListing);
router.post("/:id/approve", verifyToken, verifyAdmin, approveListing);
router.post("/:id/reject", verifyToken, verifyAdmin, rejectListing);
router.post("/:id/feature", verifyToken, verifyAdmin, featureListing);
router.delete("/:id/remove", verifyToken, verifyAdmin, removeListingAsAdmin);
router.get("/:id", getListing);
router.put("/:id", verifyToken, verifyApprovedSeller, putListing);
router.delete("/:id", verifyToken, verifyApprovedSeller, removeMyListing);

export default router;
