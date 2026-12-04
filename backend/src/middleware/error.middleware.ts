import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { sendError } from "../utils/response";
import { PartnerPayoutDomainError, sendPayoutErrorResponse } from "../validators/partner-payout.schema";

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Preserve full redacted error details in server-side logs
  logger.error(`[UnhandledError] ${req.method} ${req.originalUrl}:`, err?.stack || err?.message || err);

  if (err instanceof PartnerPayoutDomainError) {
    sendPayoutErrorResponse(res, err);
    return;
  }

  const rawStatus = Number(err?.status || err?.statusCode || 500);
  const statusCode = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  const rawMessage =
    statusCode === 500
      ? "Internal server error"
      : err?.message || "An unexpected error occurred";
  const safeCode = typeof err?.code === "string" && statusCode < 500 ? err.code : undefined;

  sendError(res, rawMessage, statusCode, safeCode);
}
