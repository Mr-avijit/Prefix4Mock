import { Request, Response } from "express";
import { getAdminClient } from "../config/supabase";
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
      const adminClient = getAdminClient();
      const start = Date.now();
      const { data, error } = await adminClient.from("system_settings").select("key").limit(1);
      const latencyMs = Date.now() - start;

      if (error) {
        sendError(res, `Supabase connection failed: ${error.message}`, 503);
        return;
      }

      sendSuccess(res, {
        database: "connected",
        latencyMs,
        timestamp: new Date().toISOString(),
      });
    } catch (err: any) {
      sendError(res, err.message || "Database connection error", 503);
    }
  }
}
