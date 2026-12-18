import { Prisma, PrismaClient } from "@prisma/client";
import { env } from "../config/env.js";

export type DbClient = PrismaClient | Prisma.TransactionClient;

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export async function verifyDatabaseConnection(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
  console.log("[db] PostgreSQL connection verified via Prisma");
}

export async function closeDatabase(): Promise<void> {
  await prisma.$disconnect();
  console.log("[db] Prisma client disconnected");
}
