import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { sendError } from "../utils/response";
import { config } from "../config/env";

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Preserve full error details in server-side logs
  logger.error(`[UnhandledError] ${req.method} ${req.originalUrl}:`, err.stack || err.message || err);

  const statusCode = err.status || err.statusCode || 500;
  const message = statusCode >= 500
    ? "Internal server error"
    : err.message || "An unexpected error occurred";

  sendError(res, message, statusCode);
}
