import { Response } from "express";
import { sanitizeString } from "./redactor";

// Production safety: Enable seamless BigInt JSON serialization across all Express responses
if (typeof (BigInt.prototype as any).toJSON !== "function") {
  (BigInt.prototype as any).toJSON = function () {
    const num = Number(this);
    return Number.isSafeInteger(num) ? num : this.toString();
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
  code?: string;
}

const SENSITIVE_INFRA_OR_STACK_REGEX =
  /syntax error|relation .* does not exist|column .* does not exist|violates .* constraint|invalid input syntax|\bprisma\b|\bsupabase\b|\bpostgrest\b|connect ECONNREFUSED|\n\s+at\s+/i;

/**
 * Sanitizes client-facing error messages across both 4xx and 5xx responses without breaking
 * safe validation feedback or leaking PII, ciphertext, hashes, secrets, DB errors, or stack traces.
 */
export function sanitizeClientErrorMessage(error: string, statusCode: number): string {
  const raw = typeof error === "string" ? error : "Internal server error";
  const redacted = sanitizeString(raw);
  const containsSensitiveInfra = SENSITIVE_INFRA_OR_STACK_REGEX.test(redacted);

  if (statusCode === 500 || statusCode > 503 || (statusCode >= 501 && statusCode !== 503)) {
    return "Internal server error";
  }

  if (statusCode === 503) {
    return containsSensitiveInfra ? "Service temporarily unavailable" : redacted;
  }

  if (containsSensitiveInfra) {
    return "Request could not be processed";
  }

  return redacted;
}

export function sendSuccess<T>(
  res: Response,
  data?: T,
  message?: string,
  statusCode: number = 200
): Response {
  const body: ApiResponse<T> = {
    success: true,
  };
  if (message) body.message = message;
  if (data !== undefined) body.data = data;
  return res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  error: string = "Internal server error",
  statusCode: number = 500,
  errorCode?: string
): Response {
  const safeErrorMessage = sanitizeClientErrorMessage(error, statusCode);

  const body: ApiResponse = {
    success: false,
    message: safeErrorMessage,
    error: safeErrorMessage,
  };
  if (errorCode) {
    body.code = errorCode;
  }

  return res.status(statusCode).json(body);
}
