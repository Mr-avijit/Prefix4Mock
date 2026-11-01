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
  return res.status(statusCode).json({
    success: false,
    error,
  });
}
