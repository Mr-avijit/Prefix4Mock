import { Request, Response } from "express";
import { query } from "../config/db";
import { sendSuccess, sendError } from "../utils/response";

export class HealthController {
  static async check(req: Request, res: Response): Promise<void> {
    sendSuccess(res, {
      status: "healthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      service: "prefix4mock-backend",
    });
  }

  static async checkSupabase(req: Request, res: Response): Promise<void> {
    try {
      const start = Date.now();
      await query("SELECT 1 AS readiness");
      const latencyMs = Date.now() - start;

      sendSuccess(res, {
        database: "connected",
        provider: "postgresql",
        latencyMs,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      sendError(res, err.message || "Database connection error", 503);
    }
  }
}
