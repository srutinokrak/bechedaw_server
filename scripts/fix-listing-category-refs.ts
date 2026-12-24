/**
 * One-time data fix: replaces placeholder categoryId values in existing
 * listings with the real ObjectId of the matching category document.
 *
 * Approved approach (user confirmed 2026-12-23):
 * - REPLACE_WITH_ELECTRONICS_CATEGORY_ID -> Electronics category _id
 * - REPLACE_WITH_HOME_LIVING_CATEGORY_ID  -> Home & Living category _id
 *
 * Run: npx tsx scripts/fix-listing-category-refs.ts
 */
import "dotenv/config";
import type { Document, WithId } from "mongodb";
import { connectToDatabase, closeDatabaseConnection } from "../src/config/db.js";

const placeholderToCategoryName: Record<string, string> = {
  REPLACE_WITH_ELECTRONICS_CATEGORY_ID: "Electronics",
  REPLACE_WITH_HOME_LIVING_CATEGORY_ID: "Home & Living",
};

async function main(): Promise<void> {
  const db = await connectToDatabase();

  const categories = await db
    .collection<Document>("categories")
    .find()
    .toArray();
  const byName = new Map(
    categories.map((category: WithId<Document>) => [
      typeof category.name === "string" ? category.name.trim().toLowerCase() : "",
      category,
    ]),
  );

  for (const [placeholder, categoryName] of Object.entries(placeholderToCategoryName)) {
    const category = byName.get(categoryName.toLowerCase());
    if (!category) {
      throw new Error(`Category "${categoryName}" not found; aborting without changes.`);
    }
    if (typeof category._id?.toHexString !== "function") {
      throw new Error(`Category "${categoryName}" has an invalid _id; aborting without changes.`);
    }

    const categoryId = category._id.toHexString();

    const result = await db.collection("listings").updateMany(
      { categoryId: placeholder },
      {
        $set: {
          categoryId,
          updatedAt: new Date(),
        },
      },
    );

    console.log(
      `${placeholder} -> ${categoryName} (${categoryId}): ` +
        `${result.matchedCount} matched, ${result.modifiedCount} updated`,
    );
  }

  // Verify: no listing should keep a placeholder categoryId.
  const remaining = await db
    .collection("listings")
    .find({ categoryId: { $regex: "^REPLACE_WITH_" } })
    .toArray();
  if (remaining.length > 0) {
    throw new Error(`${remaining.length} listings still hold placeholder categoryId values.`);
  }
  console.log("Verification passed: no placeholder categoryId values remain.");

  await closeDatabaseConnection();
}

main().catch(async (error) => {
  console.error(error);
  await closeDatabaseConnection().catch(() => undefined);
  process.exit(1);
});
