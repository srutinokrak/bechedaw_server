import type { NextFunction, Request, Response } from "express";

export function verifyBuyer(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (req.user?.role !== "user" && req.user?.role !== "seller") {
    res.status(403).json({ success: false, message: "Buyer access required" });
    return;
  }

  next();
}
