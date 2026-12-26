import type { Filter, Sort } from "mongodb";
import { HttpError, escapeRegex, parseObjectId } from "../shared/http.js";
import { listingsModule } from "./listings.module.js";
import type { Listing } from "./model.js";
import type { Db } from "mongodb";

const listingConditions = ["new", "like-new", "used", "refurbished"] as const;
const allowedSortFields = ["createdAt", "price", "views"] as const;

export type ListingQuery = {
  page?: unknown;
  limit?: unknown;
  search?: unknown;
  q?: unknown;
  categoryId?: unknown;
  minPrice?: unknown;
  maxPrice?: unknown;
  condition?: unknown;
  location?: unknown;
  sortBy?: unknown;
  sortOrder?: unknown;
  featured?: unknown;
};

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new HttpError(400, `${field} must be a string`);
  return value.trim();
}

function parsePage(value: unknown, fallback: number, max: number): number {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new HttpError(400, `Pagination value must be between 1 and ${max}`);
  }
  return parsed;
}

function parsePrice(value: unknown, name: string): number | undefined {
  if (value === undefined || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new HttpError(400, `${name} must be a non-negative number`);
  }
  return parsed;
}

function validateListingInput(input: Record<string, unknown>) {
  const title = optionalString(input.title, "Title");
  const description = optionalString(input.description, "Description");
  const location = optionalString(input.location, "Location");
  const categoryId = optionalString(input.categoryId, "Category");
  const condition = optionalString(input.condition, "Condition");
  const price = parsePrice(input.price, "Price");

  if (!title || !description || !location || !categoryId || !condition || price === undefined) {
    throw new HttpError(400, "Title, description, price, category, condition, and location are required");
  }
  if (price <= 0) throw new HttpError(400, "Price must be greater than zero");
  if (!listingConditions.includes(condition as (typeof listingConditions)[number])) {
    throw new HttpError(400, "Invalid listing condition");
  }
  if (!Array.isArray(input.images) || input.images.length === 0) {
    throw new HttpError(400, "At least one listing image is required");
  }

  const images = input.images.map((image) => {
    if (typeof image !== "string") throw new HttpError(400, "Listing images must be URLs");
    let url: URL;
    try {
      url = new URL(image);
    } catch {
      throw new HttpError(400, "Listing images must be valid URLs");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new HttpError(400, "Listing images must use HTTP or HTTPS");
    }
    return url.toString();
  });

  return {
    title,
    description,
    location,
    categoryId: parseObjectId(categoryId).toHexString(),
    condition: condition as Listing["condition"],
    price,
    images,
  };
}

export async function listPublicListings(db: Db, query: ListingQuery) {
  const page = parsePage(query.page, 1, Number.MAX_SAFE_INTEGER);
  const limit = parsePage(query.limit, 12, 100);
  const search = optionalString(query.search ?? query.q, "Search") ?? "";
  const categoryId = optionalString(query.categoryId, "Category");
  const condition = optionalString(query.condition, "Condition");
  const location = optionalString(query.location, "Location");
  const minPrice = parsePrice(query.minPrice, "Minimum price");
  const maxPrice = parsePrice(query.maxPrice, "Maximum price");
  const sortBy = optionalString(query.sortBy, "Sort field") ?? "createdAt";
  const sortOrder = optionalString(query.sortOrder, "Sort order") ?? "desc";

  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    throw new HttpError(400, "Minimum price cannot exceed maximum price");
  }
  if (!allowedSortFields.includes(sortBy as (typeof allowedSortFields)[number])) {
    throw new HttpError(400, "Unsupported sort field");
  }
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    throw new HttpError(400, "Sort order must be asc or desc");
  }
  if (condition && !listingConditions.includes(condition as (typeof listingConditions)[number])) {
    throw new HttpError(400, "Invalid listing condition");
  }

  const filter: Filter<Listing> = {
    status: { $in: ["approved", "active"] },
    isActive: { $ne: false },
  };
  if (query.featured !== undefined && query.featured !== "true" && query.featured !== "false") {
    throw new HttpError(400, "Featured must be true or false");
  }
  if (query.featured === "true") filter.isFeatured = true;
  if (search) {
    const safeSearch = escapeRegex(search);
    filter.$or = [
      { title: { $regex: safeSearch, $options: "i" } },
      { description: { $regex: safeSearch, $options: "i" } },
    ];
  }
  if (categoryId) filter.categoryId = parseObjectId(categoryId).toHexString();
  if (condition) filter.condition = condition as Listing["condition"];
  if (location) filter.location = { $regex: escapeRegex(location), $options: "i" };
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {
      ...(minPrice !== undefined ? { $gte: minPrice } : {}),
      ...(maxPrice !== undefined ? { $lte: maxPrice } : {}),
    };
  }

  const sort: Sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };
  const collection = listingsModule.collection(db);
  const [listings, total] = await Promise.all([
    collection.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).toArray(),
    collection.countDocuments(filter),
  ]);
  return { listings, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function getPublicListing(db: Db, id: unknown) {
  const _id = parseObjectId(id);
  const listing = await listingsModule.collection(db).findOneAndUpdate(
    { _id, status: { $in: ["approved", "active"] }, isActive: { $ne: false } },
    { $inc: { views: 1 } },
    { returnDocument: "after" },
  );
  if (!listing) throw new HttpError(404, "Listing not found");
  return listing;
}

export async function listSellerListings(db: Db, sellerId: string) {
  return listingsModule
    .collection(db)
    .find({ sellerId })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function createListing(
  db: Db,
  sellerId: string,
  input: Record<string, unknown>,
) {
  const values = validateListingInput(input);
  const category = await db.collection("categories").findOne({
    _id: parseObjectId(values.categoryId),
    isActive: { $ne: false },
  });
  if (!category) throw new HttpError(400, "The selected category is unavailable");

  const listing: Listing = {
    ...values,
    sellerId,
    status: "pending",
    isActive: true,
    isFeatured: false,
    views: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const result = await listingsModule.collection(db).insertOne(listing);
  return { ...listing, _id: result.insertedId };
}

export async function updateListing(
  db: Db,
  id: unknown,
  sellerId: string,
  input: Record<string, unknown>,
) {
  const _id = parseObjectId(id);
  const collection = listingsModule.collection(db);
  const existing = await collection.findOne({ _id });
  if (!existing) throw new HttpError(404, "Listing not found");
  if (existing.sellerId !== sellerId) throw new HttpError(403, "You can only edit your own listings");

  const hasActiveOrder = await db.collection("orders").findOne({
    listingId: _id.toHexString(),
    status: { $in: ["confirmed", "shipped", "delivered"] },
  });
  if (hasActiveOrder || existing.status === "sold") {
    throw new HttpError(409, "Cannot edit a listing with a confirmed order");
  }

  const values = validateListingInput(input);
  const category = await db.collection("categories").findOne({
    _id: parseObjectId(values.categoryId),
    isActive: { $ne: false },
  });
  if (!category) throw new HttpError(400, "The selected category is unavailable");

  const updated = await collection.findOneAndUpdate(
    { _id, sellerId },
    { $set: { ...values, status: "pending", updatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!updated) throw new HttpError(404, "Listing not found");
  return updated;
}

export async function deleteListing(
  db: Db,
  id: unknown,
  sellerId: string,
) {
  const _id = parseObjectId(id);
  const collection = listingsModule.collection(db);
  const existing = await collection.findOne({ _id });
  if (!existing) throw new HttpError(404, "Listing not found");
  if (existing.sellerId !== sellerId) throw new HttpError(403, "You can only delete your own listings");

  const hasOrder = await db.collection("orders").findOne({ listingId: _id.toHexString() });
  if (hasOrder) {
    await collection.updateOne({ _id }, { $set: { isActive: false, updatedAt: new Date() } });
    return;
  }
  await collection.deleteOne({ _id });
}

export async function listAdminListings(db: Db, query: Record<string, unknown>) {
  const statuses: readonly Listing["status"][] = [
    "pending",
    "approved",
    "rejected",
    "sold",
    "active",
  ];
  const filter: Filter<Listing> = {};
  const search = query.search;
  const status = query.status;
  const categoryId = query.categoryId;
  const sellerId = query.sellerId;
  const isFeatured = query.isFeatured;
  const sortBy = query.sortBy ?? "createdAt";
  const sortOrder = query.sortOrder ?? "desc";

  if (search !== undefined) {
    if (typeof search !== "string") throw new HttpError(400, "Search must be a string");
    const searchText = search.trim();
    if (searchText) {
      const safeSearch = escapeRegex(searchText);
      filter.$or = [
        { title: { $regex: safeSearch, $options: "i" } },
        { description: { $regex: safeSearch, $options: "i" } },
      ];
    }
  }
  if (status !== undefined) {
    if (typeof status !== "string" || !statuses.includes(status as Listing["status"])) {
      throw new HttpError(400, "Invalid listing status");
    }
    filter.status = status as Listing["status"];
  }
  if (categoryId !== undefined) {
    if (typeof categoryId !== "string") throw new HttpError(400, "Category must be a string");
    filter.categoryId = parseObjectId(categoryId).toHexString();
  }
  if (sellerId !== undefined) {
    if (typeof sellerId !== "string" || !sellerId.trim()) {
      throw new HttpError(400, "Seller ID must be a non-empty string");
    }
    filter.sellerId = sellerId.trim();
  }
  if (isFeatured !== undefined) {
    if (isFeatured !== "true" && isFeatured !== "false") {
      throw new HttpError(400, "Featured filter must be true or false");
    }
    filter.isFeatured = isFeatured === "true";
  }
  if (sortBy !== "createdAt" && sortBy !== "price" && sortBy !== "views") {
    throw new HttpError(400, "Unsupported sort field");
  }
  if (sortOrder !== "asc" && sortOrder !== "desc") {
    throw new HttpError(400, "Sort order must be asc or desc");
  }

  return listingsModule
    .collection(db)
    .find(filter)
    .sort({ [sortBy]: sortOrder === "asc" ? 1 : -1 })
    .limit(500)
    .toArray();
}

export async function reviewListing(
  db: Db,
  id: unknown,
  action: "approve" | "reject",
) {
  const _id = parseObjectId(id);
  const result = await listingsModule.collection(db).updateOne(
    { _id },
    {
      $set: {
        status: action === "approve" ? "approved" : "rejected",
        isActive: action === "approve",
        updatedAt: new Date(),
      },
    },
  );
  if (result.matchedCount === 0) throw new HttpError(404, "Listing not found");
}

export async function setListingFeatured(db: Db, id: unknown, isFeatured: unknown) {
  if (typeof isFeatured !== "boolean") {
    throw new HttpError(400, "Featured status must be a boolean");
  }
  const result = await listingsModule.collection(db).updateOne(
    { _id: parseObjectId(id) },
    { $set: { isFeatured, updatedAt: new Date() } },
  );
  if (!result.matchedCount) throw new HttpError(404, "Listing not found");
}

export async function removeListing(db: Db, id: unknown) {
  const _id = parseObjectId(id);
  const hasOrder = await db.collection("orders").findOne({ listingId: _id.toHexString() });
  if (hasOrder) {
    const result = await listingsModule.collection(db).updateOne(
      { _id },
      { $set: { isActive: false, updatedAt: new Date() } },
    );
    if (!result.matchedCount) throw new HttpError(404, "Listing not found");
    return;
  }
  const result = await listingsModule.collection(db).deleteOne({ _id });
  if (!result.deletedCount) throw new HttpError(404, "Listing not found");
}
