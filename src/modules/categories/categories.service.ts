import type { Category } from "./model.js";
import { categoriesModule } from "./categories.module.js";
import { HttpError, parseObjectId } from "../shared/http.js";
import type { Db, ObjectId } from "mongodb";

export type CategoryInput = Pick<Category, "name" | "description"> &
  Partial<Pick<Category, "image" | "isActive">>;

function validateCategory(input: Partial<CategoryInput>): void {
  if (input.name !== undefined && (typeof input.name !== "string" || !input.name.trim())) {
    throw new HttpError(400, "Category name must be a non-empty string");
  }
  if (
    input.description !== undefined &&
    (typeof input.description !== "string" || !input.description.trim())
  ) {
    throw new HttpError(400, "Category description must be a non-empty string");
  }
  if (
    input.image !== undefined &&
    typeof input.image !== "string"
  ) {
    throw new HttpError(400, "Category image must be a URL string");
  }
  if (input.isActive !== undefined && typeof input.isActive !== "boolean") {
    throw new HttpError(400, "Category active status must be a boolean");
  }
}

export async function listCategories(db: Db, includeInactive = false) {
  return categoriesModule
    .collection(db)
    .find(includeInactive ? {} : { isActive: { $ne: false } })
    .sort({ name: 1 })
    .toArray();
}

export async function createCategory(db: Db, input: CategoryInput) {
  validateCategory(input);
  const name = input.name.trim();
  const exists = await categoriesModule.collection(db).findOne({
    name: { $regex: `^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  });
  if (exists) throw new HttpError(409, "Category already exists");

  const category: Category = {
    name,
    description: input.description.trim(),
    image: input.image?.trim() ?? "",
    isActive: input.isActive ?? true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const result = await categoriesModule.collection(db).insertOne(category);
  return { ...category, _id: result.insertedId };
}

export async function updateCategory(
  db: Db,
  id: unknown,
  input: Partial<CategoryInput>,
) {
  validateCategory(input);
  const _id: ObjectId = parseObjectId(id);
  const update: Partial<Category> = { updatedAt: new Date() };
  if (input.name !== undefined) update.name = input.name.trim();
  if (input.description !== undefined) update.description = input.description.trim();
  if (input.image !== undefined) update.image = input.image.trim();
  if (input.isActive !== undefined) update.isActive = input.isActive;
  if (Object.keys(update).length === 1) {
    throw new HttpError(400, "At least one category field is required");
  }

  const result = await categoriesModule.collection(db).findOneAndUpdate(
    { _id },
    { $set: update },
    { returnDocument: "after" },
  );
  if (!result) throw new HttpError(404, "Category not found");
  return result;
}

export async function deleteCategory(db: Db, id: unknown) {
  const _id = parseObjectId(id);
  const categoryId = _id.toHexString();
  const hasListings = await db.collection("listings").findOne({
    categoryId,
    status: { $ne: "removed" },
  });
  if (hasListings) {
    throw new HttpError(409, "Cannot delete a category with attached listings");
  }

  const result = await categoriesModule.collection(db).deleteOne({ _id });
  if (result.deletedCount === 0) throw new HttpError(404, "Category not found");
}
