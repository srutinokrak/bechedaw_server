import { GoogleGenAI } from "@google/genai";
import type { Db } from "mongodb";
import { listPublicListings } from "../listings/listings.service.js";
import { HttpError } from "../shared/http.js";

type ChatMessage = { role: "user" | "assistant"; content: string };

function readMessages(input: unknown): ChatMessage[] {
  if (!Array.isArray(input)) throw new HttpError(400, "Messages are required");
  const messages: ChatMessage[] = [];
  for (const item of input.slice(-12)) {
    if (!item || typeof item !== "object") continue;
    const { role, content } = item as Record<string, unknown>;
    if ((role === "user" || role === "assistant") && typeof content === "string" && content.trim()) {
      messages.push({ role, content: content.trim().slice(0, 2000) });
    }
  }
  if (messages.at(-1)?.role !== "user") throw new HttpError(400, "A user message is required");
  return messages;
}

const stopWords = new Set([
  "i", "a", "an", "the", "need", "want", "looking", "for", "find", "show", "me",
  "please", "used", "new", "like", "refurbished", "good", "under", "below", "less",
  "than", "up", "to", "budget", "bdt", "in", "near", "of", "and", "or", "with",
  "how", "do", "does", "can", "i", "what", "is", "are", "about", "buy", "sell",
  "payment", "payments", "review", "reviews", "seller", "listing", "listings",
]);

async function findRecommendations(db: Db, text: string) {
  const lower = text.toLowerCase();
  const categories = await db.collection("categories").find(
    { isActive: { $ne: false } }, { projection: { name: 1 } },
  ).toArray();
  const matchedCategory = categories.find(category =>
    typeof category.name === "string" && lower.includes(category.name.toLowerCase()));
  const priceMatch = /(?:under|below|less than|up to|budget(?: of)?)\s*৳?\s*([\d,]+(?:\.\d+)?)/i.exec(text);
  const maxPrice = priceMatch ? Number(priceMatch[1]?.replace(/,/g, "")) : undefined;
  const locationMatch = /\b(?:in|near)\s+([a-z]+(?:\s+[a-z]+)?)/i.exec(text);
  const location = locationMatch?.[1]?.trim().replace(/\s+(please|under|below|with)$/i, "");
  const condition = /\blike[- ]new\b/i.test(text) ? "like-new"
    : /\bused\b/i.test(text) ? "used"
    : /\brefurbished\b/i.test(text) ? "refurbished"
    : /\bnew\b/i.test(text) ? "new" : undefined;
  const words = [...new Set((lower.match(/[a-z0-9]+/g) ?? []).filter(word =>
    word.length > 2 && !stopWords.has(word) && !/^\d+$/.test(word) &&
    !location?.toLowerCase().split(" ").includes(word)
  ))].slice(0, 5);
  if (!words.length && !matchedCategory) return [];
  const filters = {
    ...(Number.isFinite(maxPrice) ? { maxPrice } : {}),
    ...(location ? { location } : {}),
    ...(condition ? { condition } : {}),
  };
  const pages = await Promise.all([
    ...words.map(search => listPublicListings(db, { search, limit: 12, ...filters })),
    ...(matchedCategory ? [listPublicListings(db, {
      categoryId: String(matchedCategory._id), limit: 12, ...filters,
    })] : []),
  ]);
  const unique = new Map(pages.flatMap(page => page.listings).map(item => [String(item._id), item]));
  return [...unique.values()].map(item => ({
    item,
    score: words.reduce((score, word) => score +
      (item.title.toLowerCase().includes(word) ? 3 : item.description.toLowerCase().includes(word) ? 1 : 0), 0),
  })).sort((a, b) => b.score - a.score).slice(0, 6).map(({ item }) => ({
    _id: String(item._id), title: item.title, description: item.description,
    price: item.price, condition: item.condition, location: item.location,
    categoryId: item.categoryId,
    categoryName: categories.find(category => String(category._id) === item.categoryId)?.name ?? null,
    image: item.images?.[0] ?? "",
  }));
}

export async function answerShoppingQuestion(db: Db, input: unknown) {
  const messages = readMessages(input);
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.startsWith("replace-with-")) throw new HttpError(503, "Assistant is not configured");
  const recommendations = await findRecommendations(db, messages.at(-1)!.content);
  const ai = new GoogleGenAI({ apiKey: key });
  const result = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    contents: messages.map(message => `${message.role}: ${message.content}`).join("\n"),
    config: {
      systemInstruction: `You are Bechedaw Assistant. Answer in the user's language. Explain marketplace
      browsing, seller approval, checkout, delivery and reviews concisely. Sellers need admin approval;
      buyers pay at checkout, mark shipped orders delivered, then review once. The app displays
      database-matched recommendations separately. Do not name products, quote prices or claim
      availability in your text. Never claim to change an account or order. If no matches are
      displayed, suggest refining the search. Do not invent platform policies.`,
      maxOutputTokens: 700,
    },
  });
  if (!result.text) throw new HttpError(502, "The assistant could not generate a response");
  return { reply: result.text, recommendations };
}
