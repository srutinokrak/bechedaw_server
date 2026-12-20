import { Router } from "express";
import { connectToDatabase } from "../../config/db.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { verifyAdmin } from "../../middleware/verifyAdmin.js";
import type { Request, Response } from "express";
import type { SellerApplication } from "./model.js";

const router = Router();

router.use(verifyToken);

router.post("/apply", async (req: Request, res: Response) => {
  try {
    const db = req.database;
    const { businessName, businessDescription, nidOrDocument } = req.body;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    if (!businessName || !businessDescription || !nidOrDocument) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    // Check if user already has a pending application
    const existingApp = await db.collection("sellerApplications").findOne({ userId, status: "pending" });

    if (existingApp) {
      return res.status(400).json({ success: false, message: "You already have a pending seller application" });
    }

    // Check if user is already a seller
    const existingUser = await db.collection("users").findOne({ _id: userId as any });
    if (existingUser?.role === "seller") {
      return res.status(400).json({ success: false, message: "You are already a seller" });
    }

    const newApplication: SellerApplication = {
      userId,
      businessName,
      businessDescription,
      nidOrDocument,
      status: "pending",
      createdAt: new Date(),
    };

    await db.collection("sellerApplications").insertOne(newApplication as any);

    res.status(201).json({ success: true, message: "Seller application submitted successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to submit seller application" });
  }
});

router.get("/my-application", async (req: Request, res: Response) => {
  try {
    const db = req.database;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const application = await db
      .collection("sellerApplications")
      .findOne({ userId });

    if (!application) {
      return res.json({ success: true, application: null });
    }

    res.json({ success: true, application });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch seller application" });
  }
});

router.get("/all", verifyAdmin, async (req: Request, res: Response) => {
  try {
    const db = req.database;
    const applications = await db.collection("sellerApplications").find().toArray();
    res.json({ success: true, applications });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch seller applications" });
  }
});

router.post("/review", verifyAdmin, async (req: Request, res: Response) => {
  try {
    const db = req.database;
    const { applicationId, status, rejectionReason, userId } = req.body;
    const adminId = req.user?.id;

    if (!applicationId || !status || !userId) {
      return res.status(400).json({ success: false, message: "Application ID, user ID, and status are required" });
    }

    if (status !== "approved" && status !== "rejected") {
      return res.status(400).json({ success: false, message: "Status must be 'approved' or 'rejected'" });
    }

    const updateData: any = {
      status,
      reviewedBy: adminId,
      reviewedAt: new Date(),
    };

    if (status === "rejected" && rejectionReason) {
      updateData.rejectionReason = rejectionReason;
    }

    await db
      .collection("sellerApplications")
      .updateOne({ _id: applicationId as any }, { $set: updateData });

    // If approved, update user role and sellerStatus
    if (status === "approved") {
      await db.collection("users").updateOne(
        { _id: userId as any },
        { $set: { role: "seller", sellerStatus: "approved" } }
      );
    }

    res.json({ success: true, message: `Seller application ${status} successfully` });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to review seller application" });
  }
});

export default router;