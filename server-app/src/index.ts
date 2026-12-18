import type { Server } from "node:http";
import { app } from "./app.js";
import { env } from "./config/env.js";
import {
  closeDatabase,
  prisma,
  verifyDatabaseConnection,
} from "./lib/db.pool.js";
import {
  startExpirationReaper,
  type ReaperHandle,
} from "./workers/expirationReaper.js";

let server: Server | undefined;
let reaper: ReaperHandle | undefined;
let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[server] Received ${signal}, shutting down gracefully...`);

  const forceTimer = setTimeout(() => {
    console.error("[server] Shutdown timed out, forcing exit");
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  try {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      console.log("[server] HTTP server closed");
    }

    if (reaper) {
      await reaper.stop();
      console.log("[reaper] Stopped");
    }

    await closeDatabase();
    process.exit(0);
  } catch (err) {
    console.error("[server] Error during shutdown:", err);
    process.exit(1);
  }
}

async function startServer(): Promise<void> {
  try {
    await verifyDatabaseConnection();
    reaper = startExpirationReaper(prisma);

    server = app.listen(env.PORT, () => {
      console.log(
        `[server] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`,
      );
    });

    server.on("error", async (err) => {
      console.error("[server] Failed to bind port:", err.message);
      await reaper?.stop().catch(() => {});
      await closeDatabase().catch(() => {});
      process.exit(1);
    });

    process.once("SIGINT", () => void shutdown("SIGINT"));
    process.once("SIGTERM", () => void shutdown("SIGTERM"));
  } catch (err) {
    console.error("[startup] Failed to start server:", err);
    await reaper?.stop().catch(() => {});
    await closeDatabase().catch(() => {});
    process.exit(1);
  }
}

void startServer();
