import type { NextFunction, Request, Response } from "express";
import type { Db } from "mongodb";
import { connectToDatabase } from "../config/db.js";

declare global {
  namespace Express {
    interface Request {
      database: Db;
    }
  }
}

export async function databaseMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    req.database = await connectToDatabase();
    next();
  } catch (error) {
    next(error);
  }
}
