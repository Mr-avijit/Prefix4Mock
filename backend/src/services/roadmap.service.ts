// backend/src/services/roadmap.service.ts
import { query } from "../config/db";
import { logger } from "../utils/logger";
import { prisma } from "../config/prisma";

export interface RoadmapFilterParams {
  search?: string;
  exam_id?: string;
  difficulty?: string;
  access_type?: string;
  sort?: "recent" | "popular" | "duration" | "title";
  page?: number;
  limit?: number;
}

export interface CreateRoadmapInput {
  title: string;
  description?: string;
  exam_id: string;
  exam_category_id?: string;
  target_duration_weeks?: number;
  estimated_total_hours?: number;
  difficulty_level?: "beginner" | "intermediate" | "advanced" | "comprehensive";
  access_type?: "free" | "subscription_protected";
  status?: "draft" | "published" | "archived";
  tags?: string[];
}

export class RoadmapService {
  /**
   * Helper to ensure tables exist in dev/test environment if migration hasn't run yet
   */
  static async ensureSchema(): Promise<void> {
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS public.library_roadmaps (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title VARCHAR(255) NOT NULL,
            description TEXT,
            exam_id UUID NOT NULL,
            exam_category_id UUID,
            target_duration_weeks INT NOT NULL DEFAULT 12,
            estimated_total_hours INT NOT NULL DEFAULT 120,
            difficulty_level VARCHAR(50) NOT NULL DEFAULT 'intermediate',
            access_type VARCHAR(50) NOT NULL DEFAULT 'free',
            status VARCHAR(50) NOT NULL DEFAULT 'draft',
            published_at TIMESTAMPTZ(6),
            created_by UUID,
            owner_role VARCHAR(50) NOT NULL DEFAULT 'admin',
            tags JSONB DEFAULT '[]'::jsonb,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS public.library_roadmap_phases (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            roadmap_id UUID NOT NULL REFERENCES public.library_roadmaps(id) ON DELETE CASCADE,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            order_index INT NOT NULL DEFAULT 1,
            target_week_start INT NOT NULL DEFAULT 1,
            target_week_end INT NOT NULL DEFAULT 4,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS public.library_roadmap_milestones (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            phase_id UUID NOT NULL REFERENCES public.library_roadmap_phases(id) ON DELETE CASCADE,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            order_index INT NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS public.library_roadmap_tasks (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            milestone_id UUID NOT NULL REFERENCES public.library_roadmap_milestones(id) ON DELETE CASCADE,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            task_type VARCHAR(50) NOT NULL DEFAULT 'read_resource',
            estimated_minutes INT NOT NULL DEFAULT 45,
            order_index INT NOT NULL DEFAULT 1,
            resource_id UUID,
            is_mandatory BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now()
        );

        CREATE TABLE IF NOT EXISTS public.library_roadmap_enrollments (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            roadmap_id UUID NOT NULL REFERENCES public.library_roadmaps(id) ON DELETE CASCADE,
            user_id UUID NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'active',
            enrolled_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            completed_at TIMESTAMPTZ(6),
            last_activity_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            target_completion_date TIMESTAMPTZ(6),
            daily_study_goal_minutes INT DEFAULT 60,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            CONSTRAINT uq_user_roadmap_enrollment UNIQUE (user_id, roadmap_id)
        );

        CREATE TABLE IF NOT EXISTS public.library_roadmap_user_progress (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            enrollment_id UUID NOT NULL REFERENCES public.library_roadmap_enrollments(id) ON DELETE CASCADE,
            user_id UUID NOT NULL,
            task_id UUID NOT NULL REFERENCES public.library_roadmap_tasks(id) ON DELETE CASCADE,
            status VARCHAR(50) NOT NULL DEFAULT 'completed',
            completed_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            notes TEXT,
            time_spent_minutes INT,
            created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
            CONSTRAINT uq_user_roadmap_task_progress UNIQUE (user_id, task_id)
        );
      `);
    } catch (err: any) {
      logger.warn("[RoadmapService.ensureSchema] Schema check:", err.message);
    }
  }

  /**
   * 1. Discovery: List Published Roadmaps with Filtering & Aggregate Statistics
   */
  static async listPublishedRoadmaps(params: RoadmapFilterParams = {}, userId?: string) {
    await this.ensureSchema();

    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const offset = (page - 1) * limit;

    const whereClauses: string[] = ["lr.status = 'published'"];
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (params.search && params.search.trim()) {
      whereClauses.push(`(lr.title ILIKE $${paramIndex} OR lr.description ILIKE $${paramIndex})`);
      queryParams.push(`%${params.search.trim()}%`);
      paramIndex++;
    }

    if (params.exam_id && params.exam_id !== "all") {
      whereClauses.push(`lr.exam_id = $${paramIndex}`);
      queryParams.push(params.exam_id);
      paramIndex++;
    }

    if (params.difficulty && params.difficulty !== "all") {
      whereClauses.push(`lr.difficulty_level = $${paramIndex}`);
      queryParams.push(params.difficulty);
      paramIndex++;
    }

    if (params.access_type && params.access_type !== "all") {
      whereClauses.push(`lr.access_type = $${paramIndex}`);
      queryParams.push(params.access_type);
      paramIndex++;
    }

    let orderBy = "lr.published_at DESC NULLS LAST";
    if (params.sort === "popular") {
      orderBy = "enrollment_count DESC";
    } else if (params.sort === "duration") {
      orderBy = "lr.target_duration_weeks ASC";
    } else if (params.sort === "title") {
      orderBy = "lr.title ASC";
    }

    const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    // Count total items
    const countQuery = `
      SELECT COUNT(*) as total
      FROM public.library_roadmaps lr
      ${whereString}
    `;
    const countRes = await query(countQuery, queryParams);
    const total = parseInt(countRes.rows[0]?.total || "0", 10);

    // Fetch items with exam names and counts
    const dataQuery = `
      SELECT 
        lr.id,
        lr.title,
        lr.description,
        lr.exam_id,
        e.name AS exam_name,
        e.code AS exam_code,
        lr.exam_category_id,
        lr.target_duration_weeks,
        lr.estimated_total_hours,
        lr.difficulty_level,
        lr.access_type,
        lr.status,
        lr.published_at,
        lr.tags,
        (SELECT COUNT(*) FROM public.library_roadmap_phases p WHERE p.roadmap_id = lr.id) AS phase_count,
        (SELECT COUNT(*) FROM public.library_roadmap_milestones m 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = lr.id) AS milestone_count,
        (SELECT COUNT(*) FROM public.library_roadmap_tasks t 
         JOIN public.library_roadmap_milestones m ON t.milestone_id = m.id 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = lr.id) AS task_count,
        (SELECT COUNT(*) FROM public.library_roadmap_enrollments en WHERE en.roadmap_id = lr.id) AS enrollment_count
      FROM public.library_roadmaps lr
      LEFT JOIN public.exams e ON lr.exam_id = e.id
      ${whereString}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    queryParams.push(limit, offset);
    const itemsRes = await query(dataQuery, queryParams);

    // If userId provided, check which roadmaps user is enrolled in
    let userEnrolledIds = new Set<string>();
    if (userId) {
      const enrollRes = await query(
        `SELECT roadmap_id FROM public.library_roadmap_enrollments WHERE user_id = $1`,
        [userId]
      );
      userEnrolledIds = new Set(enrollRes.rows.map((r: any) => r.roadmap_id));
    }

    const items = itemsRes.rows.map((r: any) => ({
      ...r,
      phase_count: parseInt(r.phase_count || "0", 10),
      milestone_count: parseInt(r.milestone_count || "0", 10),
      task_count: parseInt(r.task_count || "0", 10),
      enrollment_count: parseInt(r.enrollment_count || "0", 10),
      is_enrolled: userEnrolledIds.has(r.id),
    }));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 2. Roadmap Details: Hierarchy of Phases, Milestones, Tasks, Resources & User Progress
   */
  static async getRoadmapDetails(roadmapId: string, userId?: string, userRole?: string) {
    await this.ensureSchema();

    // 1. Fetch Roadmap
    const rmRes = await query(
      `SELECT lr.*, e.name AS exam_name, e.code AS exam_code
       FROM public.library_roadmaps lr
       LEFT JOIN public.exams e ON lr.exam_id = e.id
       WHERE lr.id = $1`,
      [roadmapId]
    );

    if (rmRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap not found.");
    }

    const roadmap = rmRes.rows[0];

    // Unpublished or archived roadmaps can only be viewed by Admin, Creator, or Enrolled Candidates
    if (roadmap.status !== "published") {
      let isEnrolled = false;
      if (userId) {
        const checkEnroll = await query(
          `SELECT 1 FROM public.library_roadmap_enrollments WHERE user_id = $1 AND roadmap_id = $2`,
          [userId, roadmapId]
        );
        isEnrolled = checkEnroll.rows.length > 0;
      }

      if (userRole !== "admin" && roadmap.created_by !== userId && !isEnrolled) {
        throw new Error("FORBIDDEN: You do not have permission to view unpublished roadmaps.");
      }
    }

    // 2. Fetch Phases
    const phasesRes = await query(
      `SELECT * FROM public.library_roadmap_phases 
       WHERE roadmap_id = $1 
       ORDER BY order_index ASC`,
      [roadmapId]
    );

    const phases = phasesRes.rows;
    const phaseIds = phases.map((p: any) => p.id);

    // 3. Fetch Milestones
    let milestones: any[] = [];
    if (phaseIds.length > 0) {
      const msRes = await query(
        `SELECT * FROM public.library_roadmap_milestones 
         WHERE phase_id = ANY($1) 
         ORDER BY order_index ASC`,
        [phaseIds]
      );
      milestones = msRes.rows;
    }
    const milestoneIds = milestones.map((m: any) => m.id);

    // 4. Fetch Tasks with Attached Library Resources
    let tasks: any[] = [];
    if (milestoneIds.length > 0) {
      const tasksRes = await query(
        `SELECT t.*, 
                res.title AS resource_title,
                res.file_extension AS resource_extension,
                res.mime_type AS resource_mime_type,
                res.file_size_bytes AS resource_size_bytes,
                res.access_type AS resource_access_type,
                res.download_policy AS resource_download_policy,
                res.status AS resource_status
         FROM public.library_roadmap_tasks t
         LEFT JOIN public.library_resources res ON t.resource_id = res.id
         WHERE t.milestone_id = ANY($1)
         ORDER BY t.order_index ASC`,
        [milestoneIds]
      );
      tasks = tasksRes.rows;
    }

    // 5. Fetch User Progress and Enrollment if userId is provided
    let enrollment: any = null;
    let userCompletedTaskIds = new Set<string>();

    if (userId) {
      const enrollRes = await query(
        `SELECT * FROM public.library_roadmap_enrollments WHERE user_id = $1 AND roadmap_id = $2`,
        [userId, roadmapId]
      );
      if (enrollRes.rows.length > 0) {
        enrollment = enrollRes.rows[0];
        const progressRes = await query(
          `SELECT task_id, status FROM public.library_roadmap_user_progress 
           WHERE enrollment_id = $1 AND status = 'completed'`,
          [enrollment.id]
        );
        userCompletedTaskIds = new Set(progressRes.rows.map((p: any) => p.task_id));
      }
    }

    // Sanitize resource access: if an attached resource is NOT published, mark it unavailable
    const structuredTasks = tasks.map((t: any) => {
      const isResourceAvailable = t.resource_id ? t.resource_status === "published" : false;

      return {
        id: t.id,
        milestone_id: t.milestone_id,
        title: t.title,
        description: t.description,
        task_type: t.task_type,
        estimated_minutes: t.estimated_minutes,
        order_index: t.order_index,
        is_mandatory: t.is_mandatory,
        is_completed: userCompletedTaskIds.has(t.id),
        resource: t.resource_id
          ? {
              id: t.resource_id,
              title: t.resource_title,
              file_extension: t.resource_extension,
              mime_type: t.resource_mime_type || "application/octet-stream",
              file_size_bytes: Number(t.resource_size_bytes || 0),
              access_type: t.resource_access_type,
              download_policy: t.resource_download_policy,
              is_available: isResourceAvailable,
            }
          : null,
      };
    });

    // Assemble Hierarchy
    const structuredMilestones = milestones.map((m: any) => {
      const mTasks = structuredTasks.filter((t: any) => t.milestone_id === m.id);
      const mCompleted = mTasks.filter((t: any) => t.is_completed).length;
      return {
        ...m,
        tasks: mTasks,
        total_tasks: mTasks.length,
        completed_tasks: mCompleted,
        is_completed: mTasks.length > 0 && mCompleted === mTasks.length,
      };
    });

    const structuredPhases = phases.map((p: any) => {
      const pMilestones = structuredMilestones.filter((m: any) => m.phase_id === p.id);
      const pTasksCount = pMilestones.reduce((acc: number, m: any) => acc + m.total_tasks, 0);
      const pCompletedCount = pMilestones.reduce((acc: number, m: any) => acc + m.completed_tasks, 0);
      return {
        ...p,
        milestones: pMilestones,
        total_tasks: pTasksCount,
        completed_tasks: pCompletedCount,
        is_completed: pTasksCount > 0 && pCompletedCount === pTasksCount,
      };
    });

    const totalTasksCount = structuredTasks.length;
    const completedTasksCount = userCompletedTaskIds.size;
    const progressPercentage =
      totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

    // Determine next recommended task
    const nextTask = structuredTasks.find((t: any) => !t.is_completed) || null;

    return {
      roadmap: {
        ...roadmap,
        phases: structuredPhases,
        total_tasks: totalTasksCount,
        completed_tasks: completedTasksCount,
        progress_percentage: progressPercentage,
        next_task: nextTask,
        is_enrolled: Boolean(enrollment),
        enrollment_status: enrollment?.status || null,
        enrolled_at: enrollment?.enrolled_at || null,
        last_activity_at: enrollment?.last_activity_at || null,
      },
    };
  }

  /**
   * 3. Enrollment: Enroll Authenticated Aspirant in Roadmap
   */
  static async enroll(
    userId: string,
    userRole: string,
    roadmapId: string,
    options: { targetDate?: string; dailyGoalMinutes?: number } = {}
  ) {
    await this.ensureSchema();

    // 1. Role Authorization Guard
    if (userRole === "student") {
      throw new Error("ROLE_ISOLATION: School curriculum students cannot enroll in competitive exam roadmaps.");
    }

    // 2. Validate Roadmap Exists & Is Published
    const rmRes = await query(`SELECT * FROM public.library_roadmaps WHERE id = $1`, [roadmapId]);
    if (rmRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap does not exist.");
    }
    const roadmap = rmRes.rows[0];
    if (roadmap.status === "archived" && userRole !== "admin") {
      throw new Error("ROADMAP_ARCHIVED: This roadmap has been archived and is no longer accepting new enrollments.");
    }
    if (roadmap.status !== "published" && userRole !== "admin") {
      throw new Error("FORBIDDEN: Cannot enroll in unpublished roadmap.");
    }

    // 3. Subscription Entitlement Verification if Premium
    if (roadmap.access_type === "subscription_protected" && userRole !== "admin") {
      const activeSub = await prisma.user_subscriptions.findFirst({
        where: {
          user_id: userId,
          status: { in: ["active", "grace_period", "cancel_at_period_end"] as any },
          starts_at: { lte: new Date() },
          ends_at: { gte: new Date() },
        },
        include: {
          subscription_plans: { select: { name: true, visibility_type: true } },
        },
      });

      if (!activeSub) {
        throw new Error("SUBSCRIPTION_REQUIRED: This roadmap requires an active Aspirant subscription plan.");
      }

      const planRole = activeSub.subscription_plans?.visibility_type || "";
      if (planRole !== "aspirant" && planRole !== "both") {
        throw new Error("SUBSCRIPTION_ROLE_MISMATCH: An Aspirant subscription plan is required to unlock this competitive roadmap.");
      }
    }

    // 4. Idempotent Enrollment
    const existing = await query(
      `SELECT * FROM public.library_roadmap_enrollments WHERE user_id = $1 AND roadmap_id = $2`,
      [userId, roadmapId]
    );

    if (existing.rows.length > 0) {
      return {
        enrollment: existing.rows[0],
        message: "Already enrolled in this roadmap.",
      };
    }

    // 5. Create Enrollment
    const targetDate = options.targetDate ? new Date(options.targetDate) : null;
    const dailyGoal = options.dailyGoalMinutes ? Number(options.dailyGoalMinutes) : 60;

    const insertRes = await query(
      `INSERT INTO public.library_roadmap_enrollments 
       (roadmap_id, user_id, status, target_completion_date, daily_study_goal_minutes)
       VALUES ($1, $2, 'active', $3, $4)
       RETURNING *`,
      [roadmapId, userId, targetDate, dailyGoal]
    );

    return {
      enrollment: insertRes.rows[0],
      message: "Successfully enrolled in preparation roadmap.",
    };
  }

  /**
   * 4. Personal Enrollments: List User's Active & Completed Roadmaps
   */
  static async getUserEnrollments(userId: string, filterStatus?: string) {
    await this.ensureSchema();

    let whereClause = "en.user_id = $1";
    const queryParams: any[] = [userId];

    if (filterStatus && filterStatus !== "all") {
      whereClause += " AND en.status = $2";
      queryParams.push(filterStatus);
    }

    const enrollRes = await query(
      `SELECT 
        en.id AS enrollment_id,
        en.status AS enrollment_status,
        en.enrolled_at,
        en.completed_at,
        en.last_activity_at,
        en.daily_study_goal_minutes,
        en.target_completion_date,
        lr.id AS roadmap_id,
        lr.title,
        lr.description,
        lr.difficulty_level,
        lr.target_duration_weeks,
        lr.estimated_total_hours,
        lr.access_type,
        e.name AS exam_name,
        e.code AS exam_code,
        (SELECT COUNT(*) FROM public.library_roadmap_tasks t 
         JOIN public.library_roadmap_milestones m ON t.milestone_id = m.id 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = lr.id) AS total_tasks,
        (SELECT COUNT(*) FROM public.library_roadmap_user_progress up 
         WHERE up.enrollment_id = en.id AND up.status = 'completed') AS completed_tasks
       FROM public.library_roadmap_enrollments en
       JOIN public.library_roadmaps lr ON en.roadmap_id = lr.id
       LEFT JOIN public.exams e ON lr.exam_id = e.id
       WHERE ${whereClause}
       ORDER BY en.last_activity_at DESC`,
      queryParams
    );

    const items = enrollRes.rows.map((r: any) => {
      const totalTasks = parseInt(r.total_tasks || "0", 10);
      const completedTasks = parseInt(r.completed_tasks || "0", 10);
      const progressPercentage =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      return {
        ...r,
        total_tasks: totalTasks,
        completed_tasks: completedTasks,
        progress_percentage: progressPercentage,
      };
    });

    return { items };
  }

  /**
   * 5. Task Progression: Mark Task Complete or In-Progress
   */
  static async updateTaskStatus(
    userId: string,
    taskId: string,
    status: "completed" | "in_progress",
    notes?: string,
    timeSpentMinutes?: number
  ) {
    await this.ensureSchema();

    // 1. Verify Task Exists & Find Parent Roadmap
    const taskRes = await query(
      `SELECT t.id, t.title, p.roadmap_id 
       FROM public.library_roadmap_tasks t
       JOIN public.library_roadmap_milestones m ON t.milestone_id = m.id
       JOIN public.library_roadmap_phases p ON m.phase_id = p.id
       WHERE t.id = $1`,
      [taskId]
    );

    if (taskRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap task does not exist.");
    }

    const { roadmap_id } = taskRes.rows[0];

    // 2. Verify User Is Enrolled in the Roadmap
    const enrollRes = await query(
      `SELECT id, status FROM public.library_roadmap_enrollments 
       WHERE user_id = $1 AND roadmap_id = $2`,
      [userId, roadmap_id]
    );

    if (enrollRes.rows.length === 0) {
      throw new Error("FORBIDDEN: You must be enrolled in this roadmap to update task progress.");
    }

    const enrollmentId = enrollRes.rows[0].id;

    // 3. Upsert Progress Record
    await query(
      `INSERT INTO public.library_roadmap_user_progress 
       (enrollment_id, user_id, task_id, status, completed_at, notes, time_spent_minutes)
       VALUES ($1, $2, $3, $4, now(), $5, $6)
       ON CONFLICT (user_id, task_id) 
       DO UPDATE SET 
         status = EXCLUDED.status,
         completed_at = now(),
         notes = COALESCE(EXCLUDED.notes, library_roadmap_user_progress.notes),
         time_spent_minutes = COALESCE(EXCLUDED.time_spent_minutes, library_roadmap_user_progress.time_spent_minutes)`,
      [enrollmentId, userId, taskId, status, notes || null, timeSpentMinutes || null]
    );

    // 4. Update Last Activity on Enrollment
    await query(
      `UPDATE public.library_roadmap_enrollments 
       SET last_activity_at = now() 
       WHERE id = $1`,
      [enrollmentId]
    );

    // 5. Check if All Tasks Are Completed
    const countsRes = await query(
      `SELECT 
        (SELECT COUNT(*) FROM public.library_roadmap_tasks t 
         JOIN public.library_roadmap_milestones m ON t.milestone_id = m.id 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = $1) AS total_tasks,
        (SELECT COUNT(*) FROM public.library_roadmap_user_progress up 
         WHERE up.enrollment_id = $2 AND up.status = 'completed') AS completed_tasks`,
      [roadmap_id, enrollmentId]
    );

    const totalTasks = parseInt(countsRes.rows[0]?.total_tasks || "0", 10);
    const completedTasks = parseInt(countsRes.rows[0]?.completed_tasks || "0", 10);
    const isRoadmapCompleted = totalTasks > 0 && completedTasks >= totalTasks;

    if (isRoadmapCompleted) {
      await query(
        `UPDATE public.library_roadmap_enrollments 
         SET status = 'completed', completed_at = now() 
         WHERE id = $1 AND status != 'completed'`,
        [enrollmentId]
      );
    } else if (enrollRes.rows[0].status === "completed" && status === "in_progress") {
      // Reopening a task marks enrollment back to active
      await query(
        `UPDATE public.library_roadmap_enrollments 
         SET status = 'active', completed_at = NULL 
         WHERE id = $1`,
        [enrollmentId]
      );
    }

    return {
      taskId,
      status,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      progress_percentage: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      is_roadmap_completed: isRoadmapCompleted,
    };
  }

  /**
   * 6. Dashboard Widget: Active Preparation Roadmap for Aspirant Dashboard
   */
  static async getAspirantDashboardRoadmap(userId: string) {
    await this.ensureSchema();

    const activeRes = await query(
      `SELECT en.id AS enrollment_id, en.status, en.enrolled_at, en.last_activity_at,
              lr.id AS roadmap_id, lr.title, lr.difficulty_level, lr.target_duration_weeks,
              e.name AS exam_name, e.code AS exam_code
       FROM public.library_roadmap_enrollments en
       JOIN public.library_roadmaps lr ON en.roadmap_id = lr.id
       LEFT JOIN public.exams e ON lr.exam_id = e.id
       WHERE en.user_id = $1 AND en.status = 'active'
       ORDER BY en.last_activity_at DESC
       LIMIT 1`,
      [userId]
    );

    if (activeRes.rows.length === 0) {
      return null;
    }

    const activeRm = activeRes.rows[0];
    const details = await this.getRoadmapDetails(activeRm.roadmap_id, userId);

    return {
      roadmap: details.roadmap,
    };
  }

  /**
   * 7. Admin Management: Create Roadmap
   */
  static async createRoadmap(adminId: string, input: CreateRoadmapInput) {
    await this.ensureSchema();

    const insertRes = await query(
      `INSERT INTO public.library_roadmaps 
       (title, description, exam_id, exam_category_id, target_duration_weeks, estimated_total_hours, difficulty_level, access_type, status, created_by, owner_role, tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'admin', $11)
       RETURNING *`,
      [
        input.title,
        input.description || null,
        input.exam_id,
        input.exam_category_id || null,
        input.target_duration_weeks || 12,
        input.estimated_total_hours || 120,
        input.difficulty_level || "intermediate",
        input.access_type || "free",
        input.status || "draft",
        adminId,
        JSON.stringify(input.tags || []),
      ]
    );

    return insertRes.rows[0];
  }

  /**
   * 8. Admin Management: Update Roadmap Metadata
   */
  static async updateRoadmap(adminId: string, roadmapId: string, input: Partial<CreateRoadmapInput>) {
    await this.ensureSchema();

    const fields: string[] = ["updated_at = now()"];
    const params: any[] = [roadmapId];
    let idx = 2;

    if (input.title !== undefined) {
      fields.push(`title = $${idx++}`);
      params.push(input.title);
    }
    if (input.description !== undefined) {
      fields.push(`description = $${idx++}`);
      params.push(input.description);
    }
    if (input.target_duration_weeks !== undefined) {
      fields.push(`target_duration_weeks = $${idx++}`);
      params.push(input.target_duration_weeks);
    }
    if (input.estimated_total_hours !== undefined) {
      fields.push(`estimated_total_hours = $${idx++}`);
      params.push(input.estimated_total_hours);
    }
    if (input.difficulty_level !== undefined) {
      fields.push(`difficulty_level = $${idx++}`);
      params.push(input.difficulty_level);
    }
    if (input.access_type !== undefined) {
      fields.push(`access_type = $${idx++}`);
      params.push(input.access_type);
    }
    if (input.status !== undefined) {
      fields.push(`status = $${idx++}`);
      params.push(input.status);
      if (input.status === "published") {
        fields.push(`published_at = COALESCE(published_at, now())`);
      }
    }
    if (input.tags !== undefined) {
      fields.push(`tags = $${idx++}`);
      params.push(JSON.stringify(input.tags));
    }

    const updateRes = await query(
      `UPDATE public.library_roadmaps SET ${fields.join(", ")} WHERE id = $1 RETURNING *`,
      params
    );

    if (updateRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap does not exist.");
    }

    return updateRes.rows[0];
  }

  /**
   * 9. Admin Management: Delete Roadmap (Guarded against deleting roadmaps with candidate enrollments)
   */
  static async deleteRoadmap(adminId: string, roadmapId: string) {
    await this.ensureSchema();

    // Safety Guard: Check if roadmap has candidate enrollments
    const enrollCountRes = await query(
      `SELECT COUNT(*) AS total FROM public.library_roadmap_enrollments WHERE roadmap_id = $1`,
      [roadmapId]
    );
    const enrollCount = parseInt(enrollCountRes.rows[0]?.total || "0", 10);

    if (enrollCount > 0) {
      throw new Error(
        `CANNOT_DELETE_ENROLLED_ROADMAP: This roadmap has ${enrollCount} enrolled candidate(s) with learning progress. Archive the roadmap instead to preserve candidate study records.`
      );
    }

    const delRes = await query(`DELETE FROM public.library_roadmaps WHERE id = $1 RETURNING id`, [
      roadmapId,
    ]);

    if (delRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap not found.");
    }

    return { id: roadmapId, deleted: true };
  }

  /**
   * 10. Admin Management: Publish / Unpublish Roadmap
   */
  static async setPublishStatus(adminId: string, roadmapId: string, publish: boolean) {
    await this.ensureSchema();

    const status = publish ? "published" : "draft";
    const updateRes = await query(
      `UPDATE public.library_roadmaps 
       SET status = $1, 
           published_at = CASE WHEN $1 = 'published' THEN COALESCE(published_at, now()) ELSE NULL END,
           updated_at = now()
       WHERE id = $2 
       RETURNING *`,
      [status, roadmapId]
    );

    if (updateRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap not found.");
    }

    return updateRes.rows[0];
  }

  /**
   * 11. Admin Management: Archive Roadmap (Preserves candidate history while retiring from discovery)
   */
  static async archiveRoadmap(adminId: string, roadmapId: string) {
    await this.ensureSchema();

    const updateRes = await query(
      `UPDATE public.library_roadmaps 
       SET status = 'archived', 
           updated_at = now()
       WHERE id = $1 
       RETURNING *`,
      [roadmapId]
    );

    if (updateRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap not found.");
    }

    return updateRes.rows[0];
  }

  /**
   * 12. Admin Management: Unarchive Roadmap (Restores archived roadmap back to draft for revision)
   */
  static async unarchiveRoadmap(adminId: string, roadmapId: string) {
    await this.ensureSchema();

    const updateRes = await query(
      `UPDATE public.library_roadmaps 
       SET status = 'draft', 
           updated_at = now()
       WHERE id = $1 
       RETURNING *`,
      [roadmapId]
    );

    if (updateRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap not found.");
    }

    return updateRes.rows[0];
  }

  /**
   * 13. Admin Management: Save Structured Phases, Milestones & Tasks with Resource Attachments
   * Safely prevents destructive deletion of tasks with active candidate progress
   */
  static async saveRoadmapStructure(adminId: string, roadmapId: string, phases: any[]) {
    await this.ensureSchema();

    // Verify roadmap exists
    const rmRes = await query(`SELECT id, status FROM public.library_roadmaps WHERE id = $1`, [roadmapId]);
    if (rmRes.rows.length === 0) {
      throw new Error("NOT_FOUND: Roadmap does not exist.");
    }

    // Check if any candidate has recorded progress in this roadmap
    const progressRes = await query(
      `SELECT COUNT(up.id) AS progress_count
       FROM public.library_roadmap_user_progress up
       JOIN public.library_roadmap_enrollments en ON up.enrollment_id = en.id
       WHERE en.roadmap_id = $1`,
      [roadmapId]
    );
    const progressCount = parseInt(progressRes.rows[0]?.progress_count || "0", 10);

    // If candidate progress exists, verify incoming structure does not drop tasks with completed progress
    if (progressCount > 0) {
      const activeTasksRes = await query(
        `SELECT DISTINCT up.task_id
         FROM public.library_roadmap_user_progress up
         JOIN public.library_roadmap_enrollments en ON up.enrollment_id = en.id
         WHERE en.roadmap_id = $1`,
        [roadmapId]
      );
      const protectedTaskIds = new Set(activeTasksRes.rows.map((r: any) => r.task_id));

      const incomingTaskIds = new Set<string>();
      for (const p of phases) {
        if (Array.isArray(p.milestones)) {
          for (const m of p.milestones) {
            if (Array.isArray(m.tasks)) {
              for (const t of m.tasks) {
                if (t.id) incomingTaskIds.add(t.id);
              }
            }
          }
        }
      }

      const missingProtectedIds = [...protectedTaskIds].filter((id) => !incomingTaskIds.has(id));
      if (missingProtectedIds.length > 0) {
        throw new Error(
          `STRUCTURE_PROGRESS_CONFLICT: Cannot remove tasks that enrolled candidates have already completed. Found ${missingProtectedIds.length} task(s) with recorded user progress.`
        );
      }
    }

    // Clear existing phases (ON DELETE CASCADE removes orphaned milestones/tasks; protected tasks are re-inserted with matching IDs)
    await query(`DELETE FROM public.library_roadmap_phases WHERE roadmap_id = $1`, [roadmapId]);

    for (let pIdx = 0; pIdx < phases.length; pIdx++) {
      const p = phases[pIdx];
      const phaseRes = await query(
        `INSERT INTO public.library_roadmap_phases 
         (roadmap_id, title, description, order_index, target_week_start, target_week_end)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          roadmapId,
          p.title || `Phase ${pIdx + 1}`,
          p.description || null,
          p.order_index || pIdx + 1,
          p.target_week_start || pIdx * 4 + 1,
          p.target_week_end || (pIdx + 1) * 4,
        ]
      );
      const phaseId = phaseRes.rows[0].id;

      if (Array.isArray(p.milestones)) {
        for (let mIdx = 0; mIdx < p.milestones.length; mIdx++) {
          const m = p.milestones[mIdx];
          const mRes = await query(
            `INSERT INTO public.library_roadmap_milestones 
             (phase_id, title, description, order_index)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
            [phaseId, m.title || `Milestone ${mIdx + 1}`, m.description || null, m.order_index || mIdx + 1]
          );
          const milestoneId = mRes.rows[0].id;

          if (Array.isArray(m.tasks)) {
            for (let tIdx = 0; tIdx < m.tasks.length; tIdx++) {
              const t = m.tasks[tIdx];
              const taskIdParam = t.id && t.id.length === 36 ? t.id : undefined;
              if (taskIdParam) {
                await query(
                  `INSERT INTO public.library_roadmap_tasks 
                   (id, milestone_id, title, description, task_type, estimated_minutes, order_index, resource_id, is_mandatory)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                  [
                    taskIdParam,
                    milestoneId,
                    t.title,
                    t.description || null,
                    t.task_type || "read_resource",
                    t.estimated_minutes || 45,
                    t.order_index || tIdx + 1,
                    t.resource_id || null,
                    t.is_mandatory !== false,
                  ]
                );
              } else {
                await query(
                  `INSERT INTO public.library_roadmap_tasks 
                   (milestone_id, title, description, task_type, estimated_minutes, order_index, resource_id, is_mandatory)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                  [
                    milestoneId,
                    t.title,
                    t.description || null,
                    t.task_type || "read_resource",
                    t.estimated_minutes || 45,
                    t.order_index || tIdx + 1,
                    t.resource_id || null,
                    t.is_mandatory !== false,
                  ]
                );
              }
            }
          }
        }
      }
    }

    return await this.getRoadmapDetails(roadmapId, adminId, "admin");
  }

  /**
   * 14. Admin Management: List All Roadmaps (Published, Drafts, Archived) with Status Filtering
   */
  static async listAllRoadmapsAdmin(
    params: RoadmapFilterParams & { status?: string } = {}
  ) {
    await this.ensureSchema();

    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(params.limit) || 20));
    const offset = (page - 1) * limit;

    const whereClauses: string[] = [];
    const queryParams: any[] = [];
    let paramIndex = 1;

    if (params.status && params.status !== "all") {
      whereClauses.push(`lr.status = $${paramIndex}`);
      queryParams.push(params.status);
      paramIndex++;
    }

    if (params.search && params.search.trim()) {
      whereClauses.push(`(lr.title ILIKE $${paramIndex} OR lr.description ILIKE $${paramIndex})`);
      queryParams.push(`%${params.search.trim()}%`);
      paramIndex++;
    }

    if (params.exam_id && params.exam_id !== "all") {
      whereClauses.push(`lr.exam_id = $${paramIndex}`);
      queryParams.push(params.exam_id);
      paramIndex++;
    }

    if (params.difficulty && params.difficulty !== "all") {
      whereClauses.push(`lr.difficulty_level = $${paramIndex}`);
      queryParams.push(params.difficulty);
      paramIndex++;
    }

    if (params.access_type && params.access_type !== "all") {
      whereClauses.push(`lr.access_type = $${paramIndex}`);
      queryParams.push(params.access_type);
      paramIndex++;
    }

    let orderBy = "lr.created_at DESC";
    if (params.sort === "popular") {
      orderBy = "enrollment_count DESC";
    } else if (params.sort === "duration") {
      orderBy = "lr.target_duration_weeks ASC";
    } else if (params.sort === "title") {
      orderBy = "lr.title ASC";
    }

    const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const countQuery = `
      SELECT COUNT(*) as total
      FROM public.library_roadmaps lr
      ${whereString}
    `;
    const countRes = await query(countQuery, queryParams);
    const total = parseInt(countRes.rows[0]?.total || "0", 10);

    const dataQuery = `
      SELECT 
        lr.id,
        lr.title,
        lr.description,
        lr.exam_id,
        e.name AS exam_name,
        e.code AS exam_code,
        lr.exam_category_id,
        lr.target_duration_weeks,
        lr.estimated_total_hours,
        lr.difficulty_level,
        lr.access_type,
        lr.status,
        lr.published_at,
        lr.created_at,
        lr.tags,
        (SELECT COUNT(*) FROM public.library_roadmap_phases p WHERE p.roadmap_id = lr.id) AS phase_count,
        (SELECT COUNT(*) FROM public.library_roadmap_milestones m 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = lr.id) AS milestone_count,
        (SELECT COUNT(*) FROM public.library_roadmap_tasks t 
         JOIN public.library_roadmap_milestones m ON t.milestone_id = m.id 
         JOIN public.library_roadmap_phases p ON m.phase_id = p.id 
         WHERE p.roadmap_id = lr.id) AS task_count,
        (SELECT COUNT(*) FROM public.library_roadmap_enrollments en WHERE en.roadmap_id = lr.id) AS enrollment_count
      FROM public.library_roadmaps lr
      LEFT JOIN public.exams e ON lr.exam_id = e.id
      ${whereString}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    queryParams.push(limit, offset);
    const itemsRes = await query(dataQuery, queryParams);

    const items = itemsRes.rows.map((r: any) => ({
      ...r,
      phase_count: parseInt(r.phase_count || "0", 10),
      milestone_count: parseInt(r.milestone_count || "0", 10),
      task_count: parseInt(r.task_count || "0", 10),
      enrollment_count: parseInt(r.enrollment_count || "0", 10),
    }));

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 15. Admin Analytics: Aggregate Roadmap & Enrollment Metrics
   */
  static async getAdminAnalytics() {
    await this.ensureSchema();

    const countsRes = await query(`
      SELECT 
        COUNT(*) AS total_roadmaps,
        COUNT(CASE WHEN status = 'published' THEN 1 END) AS published_roadmaps,
        COUNT(CASE WHEN status = 'draft' THEN 1 END) AS draft_roadmaps,
        COUNT(CASE WHEN status = 'archived' THEN 1 END) AS archived_roadmaps,
        COUNT(CASE WHEN access_type = 'subscription_protected' THEN 1 END) AS premium_roadmaps,
        (SELECT COUNT(*) FROM public.library_roadmap_enrollments) AS total_enrollments,
        (SELECT COUNT(*) FROM public.library_roadmap_enrollments WHERE status = 'completed') AS completed_enrollments
      FROM public.library_roadmaps
    `);

    const c = countsRes.rows[0];
    const totalEnrollments = parseInt(c.total_enrollments || "0", 10);
    const completedEnrollments = parseInt(c.completed_enrollments || "0", 10);

    return {
      total_roadmaps: parseInt(c.total_roadmaps || "0", 10),
      published_roadmaps: parseInt(c.published_roadmaps || "0", 10),
      draft_roadmaps: parseInt(c.draft_roadmaps || "0", 10),
      archived_roadmaps: parseInt(c.archived_roadmaps || "0", 10),
      premium_roadmaps: parseInt(c.premium_roadmaps || "0", 10),
      total_enrollments: totalEnrollments,
      completed_enrollments: completedEnrollments,
      completion_rate_percentage:
        totalEnrollments > 0 ? Math.round((completedEnrollments / totalEnrollments) * 100) : 0,
    };
  }
}
