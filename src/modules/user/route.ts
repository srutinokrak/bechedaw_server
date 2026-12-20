import { Router } from "express";
import { verifyToken } from "../../middleware/verifyToken.js";
import type { Request, Response } from "express";

const router = Router();

router.use(verifyToken);

router.get("/", async (req: Request, res: Response) => {
  try {
    const db = req.database;
    const users = await db.collection("users").find().toArray();
    res.json({ success: true, users });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch users" });
  }
});

export default router;
