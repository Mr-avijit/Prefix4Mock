import { Router, Request, Response } from "express";
import { query } from "../config/db";
import { optionalAuth, requireAuth } from "../middleware/auth.middleware";
import { AuthenticatedRequest } from "../types";
import { sendSuccess, sendError } from "../utils/response";
import { logger } from "../utils/logger";

export const taxonomyRouter = Router();

// In-memory cache for taxonomy with 5-minute TTL
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}
const CACHE_TTL_MS = 5 * 60 * 1000;
const memoryCache: Map<string, CacheEntry<any>> = new Map();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached<T>(key: string, data: T): void {
  memoryCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

export function invalidateTaxonomyCache(): void {
  memoryCache.clear();
}

/**
 * GET /api/taxonomy/education-boards
 * Returns all active education boards from PostgreSQL.
 */
taxonomyRouter.get("/education-boards", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:boards";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, name, code, description
      FROM public.boards
      WHERE status = 'active'
      ORDER BY name ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.education-boards] Error:", err.message || err);
    sendError(res, "Failed to load education boards from database.", 500);
  }
});

/**
 * GET /api/taxonomy/classes
 * Returns all active academic classes sorted by grade level from PostgreSQL.
 */
taxonomyRouter.get("/classes", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:classes";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, name, code, sort_order
      FROM public.classes
      WHERE status = 'active'
      ORDER BY sort_order ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.classes] Error:", err.message || err);
    sendError(res, "Failed to load classes from database.", 500);
  }
});

/**
 * GET /api/taxonomy/academic-streams
 * Returns active academic streams. Optionally filtered by classId or classSortOrder.
 */
taxonomyRouter.get("/academic-streams", optionalAuth, async (req: Request, res: Response) => {
  try {
    const { classId, classSortOrder } = req.query;

    let targetSortOrder: number | null = null;
    if (classSortOrder) {
      targetSortOrder = Number(classSortOrder);
    } else if (classId && typeof classId === "string") {
      const classRes = await query(`SELECT sort_order FROM public.classes WHERE id = $1 LIMIT 1`, [classId]);
      if (classRes.rows.length > 0) {
        targetSortOrder = Number(classRes.rows[0].sort_order);
      }
    }

    let sql = `
      SELECT id, name, code, description, min_class_sort_order, max_class_sort_order
      FROM public.academic_streams
      WHERE is_active = true
    `;
    const params: any[] = [];

    if (targetSortOrder !== null && !isNaN(targetSortOrder)) {
      params.push(targetSortOrder);
      sql += ` AND $1 >= min_class_sort_order AND $1 <= max_class_sort_order`;
    }

    sql += ` ORDER BY sort_order ASC, name ASC;`;

    const { rows } = await query(sql, params);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.academic-streams] Error:", err.message || err);
    sendError(res, "Failed to load academic streams from database.", 500);
  }
});

/**
 * GET /api/taxonomy/states
 * Returns all active states from PostgreSQL.
 */
taxonomyRouter.get("/states", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:states";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, name, code, country
      FROM public.states
      WHERE is_active = true
      ORDER BY sort_order ASC, name ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.states] Error:", err.message || err);
    sendError(res, "Failed to load states from database.", 500);
  }
});

/**
 * GET /api/taxonomy/districts?stateId=...
 * Cascading district selector: Returns all active districts for a selected state.
 */
taxonomyRouter.get("/districts", optionalAuth, async (req: Request, res: Response) => {
  try {
    const stateId = req.query.stateId as string;
    const stateName = req.query.stateName as string;

    if (!stateId && !stateName) {
      sendError(res, "stateId or stateName parameter is required.", 400);
      return;
    }

    let sql = `
      SELECT d.id, d.name, d.code, d.state_id
      FROM public.districts d
      JOIN public.states s ON d.state_id = s.id
      WHERE d.is_active = true
    `;
    const params: any[] = [];

    if (stateId) {
      params.push(stateId);
      sql += ` AND d.state_id = $${params.length}`;
    } else if (stateName) {
      params.push(stateName.trim());
      sql += ` AND LOWER(s.name) = LOWER($${params.length})`;
    }

    sql += ` ORDER BY d.sort_order ASC, d.name ASC;`;

    const { rows } = await query(sql, params);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.districts] Error:", err.message || err);
    sendError(res, "Failed to load districts from database.", 500);
  }
});

/**
 * GET /api/taxonomy/blocks?district=...
 * Returns distinct administrative blocks from the verified schools directory for a district.
 */
taxonomyRouter.get("/blocks", optionalAuth, async (req: Request, res: Response) => {
  try {
    const district = req.query.district as string;
    if (!district || typeof district !== "string") {
      sendError(res, "district parameter is required.", 400);
      return;
    }

    const { rows } = await query(`
      SELECT DISTINCT block
      FROM public.schools
      WHERE UPPER(district) = UPPER($1)
        AND block IS NOT NULL
        AND block <> ''
      ORDER BY block ASC;
    `, [district.trim()]);

    const blocks = rows.map((r) => r.block);
    sendSuccess(res, blocks);
  } catch (err: any) {
    logger.error("[taxonomyRouter.blocks] Error:", err.message || err);
    sendError(res, "Failed to load blocks from database.", 500);
  }
});

/**
 * GET /api/taxonomy/aspirant-exams
 * Returns all active competitive exams from PostgreSQL.
 */
taxonomyRouter.get("/aspirant-exams", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:exams";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, name, code, exam_type, description
      FROM public.exams
      WHERE status = 'active'
      ORDER BY name ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.aspirant-exams] Error:", err.message || err);
    sendError(res, "Failed to load competitive exams from database.", 500);
  }
});

/**
 * GET /api/taxonomy/expert-subjects
 * Returns all active subjects from PostgreSQL for expert qualifications.
 */
taxonomyRouter.get("/expert-subjects", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:subjects";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, name, code, description
      FROM public.subjects
      WHERE status = 'active'
      ORDER BY name ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.expert-subjects] Error:", err.message || err);
    sendError(res, "Failed to load subjects from database.", 500);
  }
});

/**
 * GET /api/taxonomy/languages
 * Returns all active platform languages from PostgreSQL.
 */
taxonomyRouter.get("/languages", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const cacheKey = "taxonomy:languages";
    const cached = getCached(cacheKey);
    if (cached) {
      sendSuccess(res, cached);
      return;
    }

    const { rows } = await query(`
      SELECT id, code, name, native_name
      FROM public.languages
      WHERE status = 'active'
      ORDER BY name ASC;
    `);

    setCached(cacheKey, rows);
    sendSuccess(res, rows);
  } catch (err: any) {
    logger.error("[taxonomyRouter.languages] Error:", err.message || err);
    sendError(res, "Failed to load languages from database.", 500);
  }
});

/**
 * GET /api/taxonomy/onboarding-options
 * Complete dynamic taxonomy for student, aspirant, and expert onboarding forms.
 * All data is served directly from the PostgreSQL database.
 */
taxonomyRouter.get("/onboarding-options", optionalAuth, async (req: Request, res: Response) => {
  try {
    const [classesRes, boardsRes, subjectsRes, examsRes, statesRes, streamsRes, languagesRes, prepLevelsRes, prepModesRes] = await Promise.all([
      query(`SELECT id, name, code, sort_order FROM public.classes WHERE status = 'active' ORDER BY sort_order ASC;`),
      query(`SELECT id, name, code, description FROM public.boards WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, name, code, description FROM public.subjects WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, name, code, exam_type, description FROM public.exams WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, name, code, country FROM public.states WHERE is_active = true ORDER BY sort_order ASC, name ASC;`),
      query(`SELECT id, name, code, description, min_class_sort_order, max_class_sort_order FROM public.academic_streams WHERE is_active = true ORDER BY sort_order ASC, name ASC;`),
      query(`SELECT id, code, name, native_name FROM public.languages WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, label, description FROM public.preparation_levels WHERE is_active = true ORDER BY sort_order ASC;`),
      query(`SELECT id, label, description FROM public.preparation_modes WHERE is_active = true ORDER BY sort_order ASC;`),
    ]);

    sendSuccess(res, {
      classes: classesRes.rows,
      boards: boardsRes.rows,
      subjects: subjectsRes.rows,
      exams: examsRes.rows,
      states: statesRes.rows,
      streams: streamsRes.rows,
      languages: languagesRes.rows,
      preparationLevels: prepLevelsRes.rows,
      preparationModes: prepModesRes.rows,
    });
  } catch (err: any) {
    logger.error("[TaxonomyRouter.getOnboardingOptions] Error:", err.message || err);
    sendError(res, "Failed to load dynamic onboarding taxonomy from database.", 500);
  }
});

/**
 * GET /api/taxonomy/options
 * Backward-compatible endpoint.
 */
taxonomyRouter.get("/options", optionalAuth, async (_req: Request, res: Response) => {
  try {
    const [classesRes, boardsRes, subjectsRes, examsRes] = await Promise.all([
      query(`SELECT id, name, code, sort_order FROM public.classes WHERE status = 'active' ORDER BY sort_order ASC;`),
      query(`SELECT id, name, code, description FROM public.boards WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, name, code, description FROM public.subjects WHERE status = 'active' ORDER BY name ASC;`),
      query(`SELECT id, name, code, exam_type, description FROM public.exams WHERE status = 'active' ORDER BY name ASC;`),
    ]);

    sendSuccess(res, {
      classes: classesRes.rows,
      boards: boardsRes.rows,
      subjects: subjectsRes.rows,
      exams: examsRes.rows,
    });
  } catch (err: any) {
    logger.error("[TaxonomyRouter.getOptions] Error:", err.message || err);
    sendError(res, "Failed to load taxonomy options.", 500);
  }
});
