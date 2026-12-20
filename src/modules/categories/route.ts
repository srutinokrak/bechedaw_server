import { Router } from "express";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import {
  getAllCategories,
  getCategories,
  postCategory,
  putCategory,
  removeCategory,
} from "./categories.controller.js";

const router = Router();

router.get("/", getCategories);
router.get("/active", getCategories);
router.get("/admin", verifyToken, verifyAdmin, getAllCategories);
router.post("/", verifyToken, verifyAdmin, postCategory);
router.put("/:id", verifyToken, verifyAdmin, putCategory);
router.delete("/:id", verifyToken, verifyAdmin, removeCategory);

export default router;
