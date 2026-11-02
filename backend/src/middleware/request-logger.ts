import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { redactSensitiveData } from "../utils/redactor";

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const { method, originalUrl, ip } = req;

  // On response finish, log summary
  res.on("finish", () => {
    const duration = Date.now() - start;
    const status = res.statusCode;

    // Do not log static assets or health checks at info level
    if (originalUrl === "/health" || originalUrl.startsWith("/static")) {
      return;
    }

    const logFn = status >= 500 ? logger.error : status >= 400 ? logger.warn : logger.info;
    logFn(`[HTTP] ${method} ${originalUrl} ${status} - ${duration}ms (IP: ${ip || "unknown"})`);
  });

  next();
}

