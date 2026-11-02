import { Response } from "express";
import { query } from "../config/db";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export class SchoolsController {
  /**
   * GET /api/schools/search
   * High-performance, location-aware school search using the 73,377 recognized school records in public.schools.
   * Priority scoring:
   *  1. Exact PIN code match (+10000)
   *  2. Exact district match (+1000)
   *  3. Exact locality/block match (+500)
   *  4. Same state match (+100)
   *  5. Name similarity / prefix (+2000 exact, +1000 prefix, +300 substring)
   */
  static async searchSchools(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const q = ((req.query.q as string) || "").trim();
      const pinCode = ((req.query.pinCode as string) || (req.query.postalCode as string) || "").trim();
      const district = ((req.query.district as string) || (req.query.city as string) || "").trim();
      const block = ((req.query.block as string) || (req.query.locality as string) || "").trim();
      const state = ((req.query.state as string) || "").trim();
      
      const limit = Math.min(Math.max(parseInt((req.query.limit as string) || "20", 10), 1), 50);
      const page = Math.max(parseInt((req.query.page as string) || "1", 10), 1);
      const offset = (page - 1) * limit;

      const hasQuery = q.length >= 2;
      const hasLocation = Boolean(pinCode || district || block || state);

      const params: any[] = [
        pinCode || "",               // $1
        district || "",              // $2
        block || "",                 // $3
        state || "",                 // $4
        q || "",                     // $5
        `${q}%`,                     // $6
        `%${q}%`,                    // $7
        hasQuery,                    // $8
        hasLocation,                 // $9
        limit,                       // $10
        offset,                      // $11
      ];

      const sql = `
        SELECT 
          id, 
          name, 
          udise_code, 
          district, 
          block, 
          state, 
          pin_code,
          (
            CASE 
              WHEN pin_code IS NOT NULL AND pin_code != '' AND (pin_code = $1 OR ($8 = true AND pin_code = $5)) THEN 10000
              ELSE 0
            END +
            CASE 
              WHEN district IS NOT NULL AND $2 != '' AND LOWER(district) = LOWER($2) THEN 1000
              ELSE 0
            END +
            CASE 
              WHEN block IS NOT NULL AND $3 != '' AND LOWER(block) = LOWER($3) THEN 500
              ELSE 0
            END +
            CASE 
              WHEN state IS NOT NULL AND $4 != '' AND LOWER(state) = LOWER($4) THEN 100
              ELSE 0
            END +
            CASE 
              WHEN $8 = true AND LOWER(name) = LOWER($5) THEN 2000
              WHEN $8 = true AND name ILIKE $6 THEN 1000
              WHEN $8 = true AND name ILIKE $7 THEN 300
              ELSE 0
            END
          ) AS relevance_score
        FROM public.schools
        WHERE status = 'active'
          AND (
            $8 = false 
            OR name ILIKE $7 
            OR udise_code ILIKE $7
            OR (pin_code IS NOT NULL AND pin_code = $5)
          )
          AND (
            $8 = true 
            OR $9 = false
            OR ($1 != '' AND pin_code IS NOT NULL AND pin_code = $1)
            OR ($2 != '' AND district IS NOT NULL AND district ILIKE $2)
            OR ($3 != '' AND block IS NOT NULL AND block ILIKE $3)
            OR ($4 != '' AND state IS NOT NULL AND state ILIKE $4)
          )
        ORDER BY relevance_score DESC, name ASC
        LIMIT $10 OFFSET $11;
      `;

      const result = await query(sql, params);

      sendSuccess(res, {
        schools: result.rows,
        page,
        limit,
        count: result.rows.length,
      });
    } catch (err: any) {
      logger.error("[SchoolsController.searchSchools] Error:", err.message || err);
      sendError(res, "Failed to search recognized schools database.", 500);
    }
  }

  /**
   * GET /api/schools/:id
   * Resolves a verified school record by its UUID.
   */
  static async getSchoolById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const result = await query(
        `SELECT id, name, udise_code, district, block, state, pin_code, status 
         FROM public.schools 
         WHERE id = $1`,
        [id]
      );

      if (result.rows.length === 0) {
        sendError(res, "School not found.", 404);
        return;
      }

      sendSuccess(res, result.rows[0]);
    } catch (err: any) {
      logger.error("[SchoolsController.getSchoolById] Error:", err.message || err);
      sendError(res, "Failed to retrieve school details.", 500);
    }
  }
}
