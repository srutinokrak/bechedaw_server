import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { getDatabase } from "./config/db.js";
import { databaseMiddleware } from "./middleware/databaseMiddleware.js";
import productRoutes from "./modules/product/route.js";
import userRoutes from "./modules/user/route.js";
import sellerApplicationsRoutes from "./modules/sellerApplications/route.js";
import categoriesRoutes from "./modules/categories/route.js";
import listingsRoutes from "./modules/listings/route.js";
import ordersRoutes from "./modules/orders/route.js";
import paymentsRoutes from "./modules/payments/route.js";
import reviewsRoutes from "./modules/reviews/route.js";
import analyticsRoutes from "./modules/analytics/route.js";
import notificationsRoutes from "./modules/notifications/notifications.route.js";
import assistantRoutes from "./modules/assistant/route.js";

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
app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json", limit: "1mb" }),
);
app.use(express.json({ limit: "1mb" }));
app.use(databaseMiddleware);
app.use("/api/users", userRoutes);
app.use("/api/seller-applications", sellerApplicationsRoutes);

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

app.use("/api/categories", categoriesRoutes);

app.use("/api/listings", listingsRoutes);
app.use("/api/orders", ordersRoutes);
app.use("/api/payments", paymentsRoutes);
app.use("/api/reviews", reviewsRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/assistant", assistantRoutes);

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
