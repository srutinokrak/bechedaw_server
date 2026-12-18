import type { NextFunction, Request, Response } from "express";

export function verifyAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.user?.role !== "admin") {
    res.status(403).json({ success: false, message: "Admin access required" });
    return;
  }

  next();
}

export function verifyApprovedSeller(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (
    req.user?.role !== "seller" ||
    req.user.sellerStatus !== "approved"
  ) {
    res.status(403).json({
      success: false,
      message: "Approved seller access required",
    });
    return;
  }

  next();
}
