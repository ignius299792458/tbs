import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),
  DB_SSL: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  CORS_ORIGINS: z.string().default("http://localhost:5173"),
  REQUEST_BODY_LIMIT: z.string().default("100kb"),
  HOLD_TTL_SECONDS: z.coerce.number().int().min(10).max(3600).default(300),
  PAYMENT_LEASE_SECONDS: z.coerce.number().int().min(5).max(300).default(60),
  REAPER_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(300_000)
    .default(15_000),
  REAPER_BATCH_SIZE: z.coerce.number().int().min(1).max(5000).default(500),
  MAX_TICKETS_PER_TIER: z.coerce.number().int().min(1).max(50).default(10),
});

const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  console.error("Invalid environment variables:");
  for (const issue of parsedEnv.error.issues) {
    console.error(`  - ${issue.path.join(".") || "env"}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsedEnv.data;

export const allowedOrigins = env.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
