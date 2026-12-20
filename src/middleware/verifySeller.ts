import type { NextFunction, Request, Response } from "express";

export function verifySeller(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.user?.role !== "seller") {
    res.status(403).json({ success: false, message: "Seller access required" });
    return;
  }

  next();
}
