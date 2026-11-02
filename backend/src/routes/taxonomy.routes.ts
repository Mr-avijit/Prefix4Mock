import { Router, Response } from "express";
import { query } from "../config/db";
import { requireAuth } from "../middleware/auth.middleware";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export const taxonomyRouter = Router();

/**
 * Helper to fetch complete active taxonomy options from PostgreSQL.
 */
async function fetchTaxonomyData() {
  const [classesRes, boardsRes, subjectsRes, examsRes] = await Promise.all([
    query(`
      SELECT id, name, code, sort_order 
      FROM public.classes 
      WHERE status = 'active' 
      ORDER BY sort_order ASC;
    `),
    query(`
      SELECT id, name, code, description 
      FROM public.boards 
      WHERE status = 'active' 
      ORDER BY name ASC;
    `),
    query(`
      SELECT id, name, code, description 
      FROM public.subjects 
      WHERE status = 'active' 
      ORDER BY name ASC;
    `),
    query(`
      SELECT id, name, code, exam_type, description 
      FROM public.exams 
      WHERE status = 'active' 
      ORDER BY name ASC;
    `),
  ]);

  return {
    classes: classesRes.rows,
    boards: boardsRes.rows,
    subjects: subjectsRes.rows,
    exams: examsRes.rows,
  };
}

/**
 * GET /api/taxonomy/onboarding-options
 * Complete dynamic taxonomy for student, aspirant, and expert onboarding forms.
 */
taxonomyRouter.get("/onboarding-options", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await fetchTaxonomyData();
    sendSuccess(res, data);
  } catch (err: any) {
    logger.error("[TaxonomyRouter.getOnboardingOptions] Error:", err.message || err);
    sendError(res, "Failed to load onboarding taxonomy options.", 500);
  }
});

/**
 * GET /api/taxonomy/options
 * Backward-compatible endpoint for existing dashboard/admin features.
 */
taxonomyRouter.get("/options", requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await fetchTaxonomyData();
    sendSuccess(res, data);
  } catch (err: any) {
    logger.error("[TaxonomyRouter.getOptions] Error:", err.message || err);
    sendError(res, "Failed to load taxonomy options.", 500);
  }
});
