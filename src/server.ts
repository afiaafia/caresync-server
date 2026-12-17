import app from "./app.js";

import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import mongoose from "mongoose";

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();

    const server = app.listen(env.PORT, () => {
      console.log(
        `CareSync API running at http://localhost:${env.PORT}`
      );

      console.log(`Environment: ${env.NODE_ENV}`);
    });

    const shutdown = (signal: string): void => {
      console.log(`${signal} received. Closing server...`);

      server.close(() => {
        void mongoose.disconnect().finally(() => {
          console.log("MongoDB disconnected.");
          console.log("Server closed.");
          process.exit(0);
        });
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    console.error("Failed to start CareSync server:", error);
    process.exit(1);
  }
};

void startServer();
