import { Response } from "express";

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
  // Production security & error response sanitization:
  // Never expose internal database, infrastructure, SQL, schema, or 500 details to clients.
  const isInternalServerError = statusCode === 500;
  const containsSensitiveDbDetails =
    statusCode >= 500 &&
    typeof error === "string" &&
    (/syntax error|relation .* does not exist|column .* does not exist|violates .* constraint|invalid input syntax|prisma|supabase|postgrest|connect ECONNREFUSED/i.test(
      error
    ));

  const safeErrorMessage =
    isInternalServerError || containsSensitiveDbDetails
      ? (statusCode === 503 ? error : "Internal server error")
      : error;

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
