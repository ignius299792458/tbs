import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import { allowedOrigins, env } from "../config/env.js";

export function registerSecurityMiddleware(app: Express): void {
  if (env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.disable("x-powered-by");

  app.use(
    helmet({
      ...(env.NODE_ENV === "production"
        ? {}
        : { contentSecurityPolicy: false }),
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        const err = Object.assign(new Error(`Origin not allowed: ${origin}`), {
          statusCode: 403,
        });
        callback(err);
      },
      methods: ["GET", "POST", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Idempotency-Key"],
      credentials: false,
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: env.REQUEST_BODY_LIMIT }));
}
