import { Response } from "express";

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  error?: string;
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
  statusCode: number = 500
): Response {
  // Production security & error response sanitization:
  // Never expose internal database, infrastructure, SQL, schema, or 500 details to clients.
  const isInternalServerError = statusCode >= 500;
  const containsSensitiveDbDetails =
    typeof error === "string" &&
    (/database error|syntax error|relation .* does not exist|column .* does not exist|violates .* constraint|invalid input syntax|prisma|supabase|postgrest|connect ECONNREFUSED/i.test(
      error
    ));

  const safeErrorMessage =
    isInternalServerError || containsSensitiveDbDetails
      ? "Internal server error"
      : error;

  return res.status(statusCode).json({
    success: false,
    error: safeErrorMessage,
  });
}
