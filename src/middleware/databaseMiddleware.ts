import type { NextFunction, Request, Response } from "express";
import type { Db } from "mongodb";
import { getDatabase } from "../config/db.js";

declare global {
  namespace Express {
    interface Request {
      database: Db;
    }
  }
}

export function databaseMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  try {
    req.database = getDatabase();
    next();
  } catch (error) {
    next(error);
  }
}
