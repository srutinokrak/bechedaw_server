import "dotenv/config";
import { connectToDatabase, closeDatabaseConnection } from "../src/config/db.js";

async function main(): Promise<void> {
  const db = await connectToDatabase();

  const categories = await db.collection("categories").find().toArray();
  console.log("=== CATEGORIES ===");
  categories.forEach((cat: any) => {
    console.log(`${cat._id.toHexString()} | ${cat.name} | active: ${cat.isActive}`);
  });

  const listings = await db.collection("listings").find().toArray();
  console.log("\n=== LISTINGS ===");
  listings.forEach((listing: any) => {
    console.log(`${listing._id.toHexString()} | ${listing.title} | categoryId: ${listing.categoryId} | status: ${listing.status}`);
  });

  console.log(`\nTotal categories: ${categories.length}`);
  console.log(`Total listings: ${listings.length}`);

  const categoryIds = new Set(categories.map((cat: any) => cat._id.toHexString()));
  let mismatchCount = 0;
  listings.forEach((listing: any) => {
    if (listing.categoryId && !categoryIds.has(listing.categoryId)) {
      console.log(`⚠️  Listing ${listing._id.toHexString()} has invalid categoryId: ${listing.categoryId}`);
      mismatchCount++;
    }
  });
  if (mismatchCount === 0) console.log("✅ Verification passed: all listings have valid categoryIds");
  else console.log(`❌ Verification failed: ${mismatchCount} listings have invalid categoryIds`);

  await closeDatabaseConnection();
}

main().catch(async (error) => {
  console.error("Error:", error);
  await closeDatabaseConnection().catch(() => undefined);
  process.exit(1);
});