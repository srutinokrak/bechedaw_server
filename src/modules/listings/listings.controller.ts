import type { Request, Response } from "express";
import { sendControllerError } from "../shared/http.js";
import {
  createListing,
  deleteListing,
  getPublicListing,
  listAdminListings,
  listPublicListings,
  listSellerListings,
  removeListing,
  reviewListing,
  setListingFeatured,
  updateListing,
} from "./listings.service.js";

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) throw new Error("Authentication middleware did not attach a user");
  return userId;
}

export async function getListings(req: Request, res: Response): Promise<void> {
  try {
    const result = await listPublicListings(req.database, req.query);
    res.json({ success: true, ...result });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch listings");
  }
}

export async function getListing(req: Request, res: Response): Promise<void> {
  try {
    const listing = await getPublicListing(req.database, req.params.id);
    res.json({ success: true, listing });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch listing");
  }
}

export async function getMyListings(req: Request, res: Response): Promise<void> {
  try {
    const listings = await listSellerListings(req.database, requireUserId(req));
    res.json({ success: true, listings });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch your listings");
  }
}

export async function getAdminListings(req: Request, res: Response): Promise<void> {
  try {
    const listings = await listAdminListings(req.database, req.query);
    res.json({ success: true, listings });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch listings");
  }
}

export async function postListing(req: Request, res: Response): Promise<void> {
  try {
    const listing = await createListing(req.database, requireUserId(req), req.body);
    res.status(201).json({
      success: true,
      message: "Listing submitted for admin approval",
      listing,
    });
  } catch (error) {
    sendControllerError(res, error, "Failed to create listing");
  }
}

export async function putListing(req: Request, res: Response): Promise<void> {
  try {
    const listing = await updateListing(
      req.database,
      req.params.id,
      requireUserId(req),
      req.body,
    );
    res.json({ success: true, listing });
  } catch (error) {
    sendControllerError(res, error, "Failed to update listing");
  }
}

export async function removeMyListing(req: Request, res: Response): Promise<void> {
  try {
    await deleteListing(req.database, req.params.id, requireUserId(req));
    res.json({ success: true, message: "Listing deleted successfully" });
  } catch (error) {
    sendControllerError(res, error, "Failed to delete listing");
  }
}

export async function approveListing(req: Request, res: Response): Promise<void> {
  try {
    await reviewListing(req.database, req.params.id, "approve");
    res.json({ success: true, message: "Listing approved successfully" });
  } catch (error) {
    sendControllerError(res, error, "Failed to approve listing");
  }
}

export async function rejectListing(req: Request, res: Response): Promise<void> {
  try {
    await reviewListing(req.database, req.params.id, "reject");
    res.json({ success: true, message: "Listing rejected successfully" });
  } catch (error) {
    sendControllerError(res, error, "Failed to reject listing");
  }
}

export async function featureListing(req: Request, res: Response): Promise<void> {
  try {
    await setListingFeatured(req.database, req.params.id, req.body?.isFeatured);
    res.json({ success: true, message: "Listing feature status updated" });
  } catch (error) {
    sendControllerError(res, error, "Failed to update listing feature status");
  }
}

export async function removeListingAsAdmin(req: Request, res: Response): Promise<void> {
  try {
    await removeListing(req.database, req.params.id);
    res.json({ success: true, message: "Listing removed successfully" });
  } catch (error) {
    sendControllerError(res, error, "Failed to remove listing");
  }
}
