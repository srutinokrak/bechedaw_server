import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { getDatabase } from "./config/db.js";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import productRoutes from "./modules/product/route.js";

const app = express();

const configuredOrigins = process.env.CORS_ORIGIN
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(
  cors({
    origin:
      configuredOrigins && configuredOrigins.length > 0
        ? configuredOrigins
        : ["http://localhost:3000"],
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(databaseMiddleware);

app.get("/", (_req, res) => {
  res.json({ success: true, message: "Bechedaw server is running" });
});

app.get("/api/health", async (_req, res) => {
  try {
    await getDatabase().admin().ping();
    res.json({ success: true, status: "ok" });
  } catch {
    res.status(503).json({ success: false, status: "unavailable" });
  }
});

app.use("/api/products", productRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

app.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction,
  ) => {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  },
);

export default app;
