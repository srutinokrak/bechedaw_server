import type { Request, Response } from "express";
import { sendControllerError } from "../shared/http.js";
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "./categories.service.js";

export async function getCategories(req: Request, res: Response): Promise<void> {
  try {
    const categories = await listCategories(req.database);
    res.json({ success: true, categories });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch categories");
  }
}

export async function getAllCategories(req: Request, res: Response): Promise<void> {
  try {
    const categories = await listCategories(req.database, true);
    res.json({ success: true, categories });
  } catch (error) {
    sendControllerError(res, error, "Failed to fetch categories");
  }
}

export async function postCategory(req: Request, res: Response): Promise<void> {
  try {
    const category = await createCategory(req.database, req.body);
    res.status(201).json({ success: true, category });
  } catch (error) {
    sendControllerError(res, error, "Failed to create category");
  }
}

export async function putCategory(req: Request, res: Response): Promise<void> {
  try {
    const category = await updateCategory(req.database, req.params.id, req.body);
    res.json({ success: true, category });
  } catch (error) {
    sendControllerError(res, error, "Failed to update category");
  }
}

export async function removeCategory(req: Request, res: Response): Promise<void> {
  try {
    await deleteCategory(req.database, req.params.id);
    res.json({ success: true, message: "Category deleted successfully" });
  } catch (error) {
    sendControllerError(res, error, "Failed to delete category");
  }
}
