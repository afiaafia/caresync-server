import mongoose from "mongoose";

import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import { authMongoClient } from "./lib/auth.js";
import { ensureDemoData } from "./scripts/ensure-demo-data.js";

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    await ensureDemoData();

    const server = app.listen(env.PORT, () => {
      console.log(`CareSync API running at http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });

    let isShuttingDown = false;

    const shutdown = (signal: string): void => {
      if (isShuttingDown) return;

      isShuttingDown = true;
      console.log(`${signal} received. Closing server...`);

      server.close(() => {
        void Promise.all([
          mongoose.disconnect(),
          authMongoClient.close(),
        ]).finally(() => {
          console.log("Database connections closed.");
          console.log("Server closed.");
          process.exit(0);
        });
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    console.error("Failed to start CareSync server:", error);

    await Promise.allSettled([
      mongoose.disconnect(),
      authMongoClient.close(),
    ]);

    process.exit(1);
  }
};

void startServer();
