import "dotenv/config";
import app from "./src/app.js";
import {
  closeDatabaseConnection,
  connectToDatabase,
} from "./src/config/db.js";

const port = Number(process.env.PORT ?? 5000);

async function startServer(): Promise<void> {
  await connectToDatabase();

  const server = app.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });

  const shutdown = async (signal: NodeJS.Signals) => {
    console.log(`Received ${signal}. Closing server.`);

    server.close(async () => {
      await closeDatabaseConnection();
      process.exit(0);
    });

    setTimeout(() => {
      process.exit(1);
    }, 10_000).unref();
  };

  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("Failed to start Bechedaw server:", error);
  process.exit(1);
});
