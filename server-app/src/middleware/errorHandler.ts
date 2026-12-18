import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    code: "NOT_FOUND",
    error: `Route not found: ${req.method} ${req.path}`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      code: err.code,
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: unknown }).status === 400
  ) {
    res
      .status(400)
      .json({ code: "INVALID_JSON", error: "Invalid JSON payload" });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") {
      res
        .status(404)
        .json({ code: "NOT_FOUND", error: "Requested record not found" });
      return;
    }
    if (err.code === "P2002") {
      res
        .status(409)
        .json({ code: "CONFLICT", error: "Duplicate record conflict" });
      return;
    }
    if (err.code === "P2034") {
      res.status(503).json({
        code: "RETRYABLE_CONFLICT",
        error: "Temporary database conflict, please retry",
      });
      return;
    }
  }

  const statusCode =
    err && typeof err === "object"
      ? "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : "status" in err && typeof err.status === "number"
          ? err.status
          : 500
      : 500;

  if (statusCode >= 500) {
    console.error("[error]", err);
  }

  const message =
    statusCode >= 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : err instanceof Error
        ? err.message
        : "Internal server error";

  res.status(statusCode).json({ code: "ERROR", error: message });
}
