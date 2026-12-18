import { Router, type Request, type Response } from "express";
import { prisma } from "./lib/db.pool.js";

export const healthRouter: Router = Router();

healthRouter.get("/", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: "ok",
      db: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[health] DB check failed:", err);
    res.status(503).json({
      status: "degraded",
      db: "disconnected",
      timestamp: new Date().toISOString(),
    });
  }
});
