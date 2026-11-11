// src/services/mock.service.ts
import { getAdminClient } from '../config/supabase';
import { prisma } from '../config/prisma';
import { LiveMock, MockStatus, MockWorkflow } from '../types/mock';
import { QuizKeyService } from './quiz-key.service';

export class MockService {
  /**
   * Fetch comprehensive session overview KPI metrics derived from real database tables.
   */
  static async getSessionDashboardSummary(
    userOrUserId: string | { userId: string; role: string },
    roleParam?: string
  ) {
    const userId =
      typeof userOrUserId === 'string' ? userOrUserId : userOrUserId.userId;
    const role =
      typeof userOrUserId === 'string'
        ? roleParam || 'admin'
        : userOrUserId.role;
    const baseWhere: any = {};

    if (role === 'expert') {
      baseWhere.created_by = userId;
    }

    // 1. Session counts by status & session_type
    const [
      totalSessions,
      scheduledSessions,
      liveSessions,
      completedSessions,
      pendingApprovals,
      mockSessionsCount,
      quizSessionsCount,
    ] = await Promise.all([
      prisma.mocks.count({ where: baseWhere }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'scheduled' } }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'live' } }),
      prisma.mocks.count({ where: { ...baseWhere, status: 'completed' } }),
      prisma.mocks.count({
        where: {
          ...(role === 'expert' ? { created_by: userId } : {}),
          status: 'pending_review',
          session_type: 'mock',
        },
      }),
      prisma.mocks.count({ where: { ...baseWhere, session_type: 'mock' } }),
      prisma.mocks.count({ where: { ...baseWhere, session_type: 'quiz' } }),
    ]);

    // 2. Pre-registered participants count (distinct users)
    const userMocks = await prisma.mocks.findMany({
      where: baseWhere,
      select: { id: true },
    });
    const mockIds = userMocks.map((m) => m.id);

    let totalRegisteredParticipants = 0;
    if (mockIds.length > 0) {
      const regCount = await prisma.session_registrations.findMany({
        where: { mock_id: { in: mockIds }, status: 'registered' },
        distinct: ['user_id'],
        select: { user_id: true },
      });
      totalRegisteredParticipants = regCount.length;
    }

    // 3. Exam attempts & average completion rate from test_sessions
    let totalStartedAttempts = 0;
    let totalCompletedAttempts = 0;
    let avgCompletionRate = 0;

    if (mockIds.length > 0) {
      const [startedCount, completedCount] = await Promise.all([
        prisma.test_sessions.count({
          where: {
            mock_id: { in: mockIds },
            status: { in: ['active', 'paused', 'submitted', 'force_submitted', 'expired'] },
          },
        }),
        prisma.test_sessions.count({
          where: {
            mock_id: { in: mockIds },
            status: { in: ['submitted', 'force_submitted', 'expired'] },
          },
        }),
      ]);

      totalStartedAttempts = startedCount;
      totalCompletedAttempts = completedCount;
      avgCompletionRate = startedCount > 0 ? Math.round((completedCount / startedCount) * 100) : 0;
    }

    return {
      success: true,
      summary: {
        totalSessions,
        scheduledSessions,
        liveSessions,
        completedSessions,
        totalParticipants: totalRegisteredParticipants,
        totalStartedAttempts,
        totalCompletedAttempts,
        avgCompletionRate,
        pendingApprovals,
        breakdown: {
          mockCount: mockSessionsCount,
          quizCount: quizSessionsCount,
        },
      },
    };
  }

  /**
   * Fetch list of mock & quiz sessions filtered by status, session_type, creator, or taxonomy.
   */
  static async getMocksList(params: {
    role?: string;
    userId?: string;
    session_type?: string;
    status?: string;
    search?: string;
    class_id?: string;
    subject_id?: string;
    exam_category_id?: string;
    target_role?: string;
    creator_role?: string;
    date?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.max(1, params.limit || 10);
    const skip = (page - 1) * limit;

    const where: any = {};

    // 1. Role ownership & Quiz isolation:
    // Experts only see their own sessions (strict privacy for Expert Quizzes and Mocks)
    if (params.role === 'expert' && params.userId) {
      where.created_by = params.userId;
    } else if (params.creator_role && params.creator_role !== 'all') {
      where.owner_role = params.creator_role;
    }

    // 2. Session Type (mock / quiz / all)
    if (params.session_type && params.session_type !== 'all') {
      where.session_type = params.session_type;
    }

    // 3. Status filter
    if (params.status && params.status !== 'all') {
      where.status = params.status as any;
    }

    // 4. Taxonomy filters
    if (params.class_id && params.class_id !== 'all') {
      where.class_id = params.class_id;
    }
    if (params.subject_id && params.subject_id !== 'all') {
      where.subject_id = params.subject_id;
    }
    if (params.exam_category_id && params.exam_category_id !== 'all') {
      where.exam_category_id = params.exam_category_id;
    }

    // 5. Target Audience filter
    if (params.target_role && params.target_role !== 'all') {
      where.target_role = { in: [params.target_role, 'all'] };
    }

    // 6. Search query
    if (typeof params.search === 'string' && params.search.trim()) {
      const term = params.search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { mock_code: { contains: term, mode: 'insensitive' } },
      ];
    }

    // 7. Date filter
    if (params.date) {
      const startOfDay = new Date(`${params.date}T00:00:00.000Z`);
      const endOfDay = new Date(`${params.date}T23:59:59.999Z`);
      where.scheduled_at = { gte: startOfDay, lte: endOfDay };
    }

    const [rawMocks, total] = await Promise.all([
      prisma.mocks.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          users: {
            select: {
              id: true,
              email: true,
              user_profiles: {
                select: { display_name: true, first_name: true, last_name: true },
              },
            },
          },
          classes: { select: { id: true, name: true, code: true } },
          subjects: { select: { id: true, name: true, code: true } },
          exams: { select: { id: true, name: true, code: true } },
          exam_categories: { select: { id: true, name: true, code: true } },
          mock_schedules: true,
          mock_questions: { select: { id: true } },
          session_registrations: { select: { id: true, user_id: true } },
          test_sessions: { select: { id: true, status: true } },
        },
      }),
      prisma.mocks.count({ where }),
    ]);

    const mocks = rawMocks.map((m) => {
      const creatorProfile = m.users?.user_profiles;
      const creatorName =
        creatorProfile?.display_name ||
        `${creatorProfile?.first_name || ''} ${creatorProfile?.last_name || ''}`.trim() ||
        m.users?.email ||
        'Platform Admin';

      const registeredCount = new Set(m.session_registrations?.map((r) => r.user_id) || []).size;
      const joinedCount = m.test_sessions?.filter((s) => s.status !== 'created').length || 0;
      const completedCount =
        m.test_sessions?.filter((s) =>
          ['submitted', 'force_submitted', 'expired'].includes(s.status)
        ).length || 0;

      return {
        id: m.id,
        mock_code: m.mock_code,
        title: m.title,
        description: m.description,
        created_by: m.created_by,
        creator_name: creatorName,
        creator: m.users ? { id: m.users.id, email: m.users.email, name: creatorName } : null,
        owner_role: m.owner_role,
        session_type: m.session_type || 'mock',
        status: m.status,
        mock_type: m.mock_type,
        duration_seconds: m.duration_seconds,
        est_duration_mins: m.est_duration_mins || Math.round(m.duration_seconds / 60),
        total_marks: Number(m.total_marks || 0),
        negative_marks: Number(m.negative_marks || 0),
        language: m.language,
        target_role: m.target_role,
        visibility: m.visibility,
        difficulty_level: m.difficulty_level,
        scheduled_at: m.scheduled_at ? m.scheduled_at.toISOString() : null,
        starts_at: m.starts_at ? m.starts_at.toISOString() : null,
        ends_at: m.ends_at ? m.ends_at.toISOString() : null,
        created_at: m.created_at.toISOString(),
        updated_at: m.updated_at.toISOString(),
        class_info: m.classes,
        subject_info: m.subjects,
        exam_info: m.exams,
        category_info: m.exam_categories,
        schedule: m.mock_schedules,
        questionsCount: m.mock_questions?.length || 0,
        registeredCount,
        joinedCount,
        completedCount,
        rejection_reason: m.rejection_reason,
      };
    });

    return {
      mocks,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Fetch a single Live Mock by ID with all relations (Schedule, Rules, Registration, Queue Items).
   */
  static async getMockById(id: string): Promise<LiveMock | null> {
    const supabase = getAdminClient();

    const { data: mock, error } = await supabase
      .from('mocks')
      .select(
        `
        *,
        creator:users!created_by(id, email),
        schedule:mock_schedules(*),
        rules_and_security:mock_rules_and_security(*),
        registration:mock_registrations(*),
        questions:mock_questions(
          id, question_id, question_order, marks_override, negative_marks_override, is_hidden, is_locked,
          question:questions(id, question_code, statement, question_type, marks, negative_marks)
        )
      `
      )
      .or(`id.eq.${id},mock_code.eq.${id}`)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return null;
      }
      console.error('[MockService.getMockById] Database Error:', error);
      throw new Error(`Database error: ${error.message}`);
    }

    if (!mock) {
      return null;
    }

    // Sort questions by question_order
    if (mock.questions && Array.isArray(mock.questions)) {
      mock.questions.sort(
        (a: any, b: any) => (a.question_order || 0) - (b.question_order || 0)
      );
    }

    return mock as unknown as LiveMock;
  }

  /**
   * Create a new Live Mock or Quiz session with full schedule, rules, and questions.
   */
  static async createMock(payload: {
    session_type?: 'mock' | 'quiz';
    title: string;
    description?: string;
    banner_url?: string | null;
    mock_type?: string;
    language?: string;
    target_role?: string;
    visibility?: string;
    est_duration_mins?: number;
    total_marks?: number;
    negative_marks?: number;
    instructions?: string;
    status?: MockStatus;
    question_ids?: string[];
    schedule?: any;
    rules?: any;
    class_id?: string | null;
    subject_id?: string | null;
    exam_id?: string | null;
    exam_category_id?: string | null;
    created_by: string;
    owner_role: string;
  }) {
    const supabase = getAdminClient();
    const sessionType = payload.session_type === 'quiz' ? 'quiz' : 'mock';
    const codePrefix = sessionType === 'quiz' ? 'LQZ' : 'LMCK';
    const sessionCode = `${codePrefix}-${Date.now().toString().slice(-6)}`;

    // Validate questions rule based on session type
    const questionIds = Array.from(new Set(payload.question_ids || []));
    if (sessionType === 'mock') {
      if (questionIds.length < 10) {
        throw new Error(
          `A minimum of 10 questions is required to schedule a Live Mock (Provided: ${questionIds.length}).`
        );
      }
    } else {
      if (questionIds.length < 3) {
        throw new Error(
          `A minimum of 3 questions is required to schedule a Quiz Session (Provided: ${questionIds.length}).`
        );
      }
    }

    // Status Assignment & Approval Workflow Enforcement:
    // - MOCK: Admin -> approved/scheduled, Expert -> pending_review (mandatory Admin approval)
    // - QUIZ: Admin -> approved/scheduled, Expert -> approved/scheduled (DIRECT ACTIVATION, NO Admin approval)
    let initialStatus: MockStatus;
    if (sessionType === 'mock') {
      if (payload.owner_role === 'expert') {
        if (
          payload.status &&
          ['live', 'scheduled', 'approved'].includes(payload.status)
        ) {
          throw new Error(
            'Forbidden: Experts cannot directly approve, publish, schedule, activate, or create live/scheduled Mock Sessions. Mock sessions require Platform Admin approval.'
          );
        }
        initialStatus = payload.status === 'draft' ? 'draft' : 'pending_review';
      } else {
        initialStatus = payload.status || 'approved';
      }
    } else {
      // Quiz sessions never require administrative review
      initialStatus = payload.status || 'approved';
    }

    const durationMins =
      payload.est_duration_mins || (sessionType === 'quiz' ? 15 : 60);

    // Calculate schedule timestamps
    const schedDate =
      payload.schedule?.exam_date ||
      new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const startTime = payload.schedule?.start_time || '10:00';
    const startIso = new Date(`${schedDate}T${startTime}:00`).toISOString();
    const endIso = new Date(
      new Date(startIso).getTime() + durationMins * 60 * 1000
    ).toISOString();

    // If session is approved, set to scheduled if start time is future, or live if now
    if (initialStatus === 'approved') {
      if (payload.schedule?.exam_type === 'instant') {
        initialStatus = 'live';
      } else {
        initialStatus =
          new Date(startIso).getTime() <= Date.now() ? 'live' : 'scheduled';
      }
    }

    const { data: mock, error } = await supabase
      .from('mocks')
      .insert({
        mock_code: sessionCode,
        title: payload.title,
        description: payload.description || null,
        created_by: payload.created_by,
        owner_role: payload.owner_role,
        session_type: sessionType,
        status: initialStatus,
        mock_type: (payload.mock_type as any) || 'full_length',
        duration_seconds: durationMins * 60,
        est_duration_mins: durationMins,
        total_marks:
          payload.total_marks || (sessionType === 'quiz' ? questionIds.length : 100),
        negative_marks: payload.negative_marks || 0,
        instructions: payload.instructions || null,
        language: payload.language || 'Bengali',
        target_role: (payload.target_role as any) || 'all',
        visibility: (payload.visibility as any) || 'public',
        class_id: payload.class_id || null,
        subject_id: payload.subject_id || null,
        exam_id: payload.exam_id || null,
        exam_category_id: payload.exam_category_id || null,
        scheduled_at: startIso,
        starts_at: startIso,
        ends_at: endIso,
      })
      .select()
      .single();

    if (error || !mock) {
      console.error('[MockService.createMock] Error:', error);
      throw new Error(error?.message || `Failed to create ${sessionType} session.`);
    }

    // Auto-generate 4-character Entry Key for scheduled or live Quiz sessions
    if (sessionType === 'quiz' && (initialStatus === 'scheduled' || initialStatus === 'live')) {
      try {
        await QuizKeyService.ensureQuizKey(mock.id);
      } catch (keyErr) {
        console.error('[MockService.createMock] Quiz key generation error:', keyErr);
      }
    }

    // Insert questions into mock_questions with preserved question_order
    if (questionIds.length > 0) {
      const marksPerQuestion = Number(
        payload.total_marks
          ? (payload.total_marks / questionIds.length).toFixed(2)
          : 1
      );
      const questionRows = questionIds.map((qId, idx) => ({
        mock_id: mock.id,
        question_id: qId,
        question_order: idx + 1,
        marks_override: marksPerQuestion,
        negative_marks_override: Number(payload.negative_marks || 0),
      }));

      const { error: qErr } = await supabase
        .from('mock_questions')
        .insert(questionRows);
      if (qErr) {
        console.error('[MockService.createMock] mock_questions error:', qErr);
      }
    }

    // Create schedule record
    await supabase.from('mock_schedules').insert({
      mock_id: mock.id,
      scheduled_start: startIso,
      scheduled_end: endIso,
      exam_type: payload.schedule?.exam_type || 'scheduled',
      exam_date: schedDate,
      start_time: startTime,
      duration_mins: durationMins,
      grace_time_mins: payload.schedule?.grace_time_mins || 10,
    });

    // Create rules and security record
    await supabase.from('mock_rules_and_security').insert({
      mock_id: mock.id,
      question_navigation: payload.rules?.question_navigation || 'free',
      random_question_order: payload.rules?.random_question_order ?? false,
      random_option_order: payload.rules?.random_option_order ?? false,
      calculator_allowed: payload.rules?.calculator_allowed ?? false,
    });

    // Create default registration record
    await supabase.from('mock_registrations').insert({
      mock_id: mock.id,
    });

    // Add initial workflow audit entry (only for mock sessions, quiz sessions are direct-published)
    if (sessionType !== 'quiz') {
      await supabase.from('mock_workflows').insert({
        mock_id: mock.id,
        from_status: null,
        to_status: initialStatus,
        changed_by: payload.created_by,
        user_role: payload.owner_role,
        notes: `${sessionType.toUpperCase()} session created with ${questionIds.length} questions. Status: ${initialStatus}.`,
      });
    }

    return mock;
  }

  /**
   * Update Live Mock metadata, schedule, rules, and questions.
   */
  static async updateMock(
    id: string,
    payload: {
      title?: string;
      description?: string;
      mock_type?: string;
      language?: string;
      target_role?: string;
      visibility?: string;
      est_duration_mins?: number;
      total_marks?: number;
      negative_marks?: number;
      instructions?: string;
      status?: MockStatus;
      schedule?: any;
      rules?: any;
      registration?: any;
      question_ids?: string[];
      updated_by: string;
      user_role: string;
    }
  ) {
    const supabase = getAdminClient();

    // 1. Fetch current mock to verify status and authorization
    const currentMock = await this.getMockById(id);
    if (!currentMock) throw new Error('Session not found.');

    if (payload.user_role === 'expert') {
      if (currentMock.created_by && currentMock.created_by !== payload.updated_by) {
        throw new Error('Forbidden: You can only edit your own sessions.');
      }
      if (currentMock.session_type === 'quiz') {
        if (currentMock.status === 'completed') {
          throw new Error('Cannot edit a completed quiz session.');
        }
        if (currentMock.status === 'live' && payload.status !== 'completed') {
          throw new Error('Cannot edit question content or settings of an active live quiz session.');
        }
      } else {
        if (
          !['draft', 'rejected', 'pending_review', 'ready_for_review'].includes(
            currentMock.status
          )
        ) {
          throw new Error(
            `Experts can only edit mock sessions in 'draft', 'pending_review' or 'rejected' status. Current status: ${currentMock.status}`
          );
        }
        if (
          payload.status &&
          ['live', 'scheduled', 'approved'].includes(payload.status)
        ) {
          throw new Error(
            'Forbidden: Experts cannot directly approve, publish, schedule, activate, or transition Mock Sessions to live. Mock sessions require Platform Admin approval.'
          );
        }
      }
    }

    // 2. Update basic fields
    const updateData: any = {};
    if (payload.title !== undefined) updateData.title = payload.title;
    if (payload.description !== undefined)
      updateData.description = payload.description;
    if (payload.mock_type !== undefined)
      updateData.mock_type = payload.mock_type;
    if (payload.language !== undefined) updateData.language = payload.language;
    if (payload.target_role !== undefined)
      updateData.target_role = payload.target_role;
    if (payload.visibility !== undefined)
      updateData.visibility = payload.visibility;
    if (payload.est_duration_mins !== undefined) {
      updateData.est_duration_mins = payload.est_duration_mins;
      updateData.duration_seconds = payload.est_duration_mins * 60;
    }
    if (payload.total_marks !== undefined)
      updateData.total_marks = payload.total_marks;
    if (payload.negative_marks !== undefined)
      updateData.negative_marks = payload.negative_marks;
    if (payload.instructions !== undefined)
      updateData.instructions = payload.instructions;
    if (payload.status !== undefined) updateData.status = payload.status;
    if ((payload as any).class_id !== undefined)
      updateData.class_id = (payload as any).class_id;
    if ((payload as any).subject_id !== undefined)
      updateData.subject_id = (payload as any).subject_id;
    if ((payload as any).exam_id !== undefined)
      updateData.exam_id = (payload as any).exam_id;
    if ((payload as any).exam_category_id !== undefined)
      updateData.exam_category_id = (payload as any).exam_category_id;

    if (Object.keys(updateData).length > 0) {
      const { error: updErr } = await supabase
        .from('mocks')
        .update(updateData)
        .eq('id', id);
      if (updErr) throw new Error(updErr.message);
    }

    // 3. Update Schedule
    if (payload.schedule) {
      const schedData: any = {
        exam_type: payload.schedule.exam_type || 'scheduled',
        exam_date: payload.schedule.exam_date || null,
        start_time: payload.schedule.start_time || null,
        end_time: payload.schedule.end_time || null,
        duration_mins:
          payload.schedule.duration_mins || payload.est_duration_mins || 60,
        grace_time_mins: payload.schedule.grace_time_mins || 0,
        countdown_enabled: payload.schedule.countdown_enabled ?? true,
        late_entry_policy: payload.schedule.late_entry_policy || 'block',
        auto_start: payload.schedule.auto_start ?? false,
        auto_end: payload.schedule.auto_end ?? true,
        timezone: payload.schedule.timezone || 'Asia/Kolkata',
      };

      if (payload.schedule.exam_date && payload.schedule.start_time) {
        const startIso = new Date(
          `${payload.schedule.exam_date}T${payload.schedule.start_time}:00`
        ).toISOString();
        schedData.scheduled_start = startIso;
        if (payload.schedule.end_time) {
          schedData.scheduled_end = new Date(
            `${payload.schedule.exam_date}T${payload.schedule.end_time}:00`
          ).toISOString();
        } else {
          schedData.scheduled_end = new Date(
            new Date(startIso).getTime() +
              (schedData.duration_mins || 60) * 60 * 1000
          ).toISOString();
        }
      }

      await supabase.from('mock_schedules').upsert({
        mock_id: id,
        ...schedData,
      });
    }

    // 4. Update Rules and Security
    if (payload.rules) {
      await supabase.from('mock_rules_and_security').upsert({
        mock_id: id,
        question_navigation: payload.rules.question_navigation || 'free',
        random_question_order: payload.rules.random_question_order ?? false,
        random_option_order: payload.rules.random_option_order ?? false,
        negative_marking_enabled:
          payload.rules.negative_marking_enabled ?? true,
        calculator_allowed: payload.rules.calculator_allowed ?? false,
        fullscreen_required: payload.rules.fullscreen_required ?? true,
        auto_submit: payload.rules.auto_submit ?? true,
        resume_allowed: payload.rules.resume_allowed ?? false,
        retake_allowed: payload.rules.retake_allowed ?? false,
        question_review_allowed: payload.rules.question_review_allowed ?? true,
        tab_switch_detection: payload.rules.tab_switch_detection ?? true,
        fullscreen_exit_detection:
          payload.rules.fullscreen_exit_detection ?? true,
        copy_paste_block: payload.rules.copy_paste_block ?? true,
        right_click_block: payload.rules.right_click_block ?? true,
        devtools_detection_warning:
          payload.rules.devtools_detection_warning ?? true,
        multiple_login_prevention:
          payload.rules.multiple_login_prevention ?? true,
        single_device_session: payload.rules.single_device_session ?? true,
        ip_logging: payload.rules.ip_logging ?? true,
      });
    }

    // 5. Update Registration Config
    if (payload.registration) {
      await supabase.from('mock_registrations').upsert({
        mock_id: id,
        registration_required:
          payload.registration.registration_required ?? true,
        reg_open_date: payload.registration.reg_open_date || null,
        reg_close_date: payload.registration.reg_close_date || null,
        max_participants: payload.registration.max_participants || null,
        unlimited_participants:
          payload.registration.unlimited_participants ?? true,
        invitation_only: payload.registration.invitation_only ?? false,
        open_for_everyone: payload.registration.open_for_everyone ?? true,
      });
    }

    // 6. Update Questions Queue if provided
    if (payload.question_ids && Array.isArray(payload.question_ids)) {
      // Remove current questions
      await supabase.from('mock_questions').delete().eq('mock_id', id);

      // Insert remapped questions
      if (payload.question_ids.length > 0) {
        const rows = payload.question_ids.map((qId, idx) => ({
          mock_id: id,
          question_id: qId,
          question_order: idx + 1,
        }));
        await supabase.from('mock_questions').insert(rows);
      }
    }

    // Ensure Quiz Entry Key is generated if Quiz is scheduled or live (preserves existing key if already generated)
    if (
      currentMock.session_type === 'quiz' &&
      (payload.status === 'scheduled' ||
        payload.status === 'live' ||
        currentMock.status === 'scheduled' ||
        currentMock.status === 'live')
    ) {
      try {
        await QuizKeyService.ensureQuizKey(id);
      } catch (keyErr) {
        console.error('[MockService.updateMock] Quiz key generation error:', keyErr);
      }
    }

    return this.getMockById(id);
  }

  /**
   * Delete a session. Experts can only delete their own sessions and never live sessions.
   */
  static async deleteMock(id: string, userId: string, userRole: string) {
    const supabase = getAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Session not found.');

    if (userRole === 'expert' && mock.created_by !== userId) {
      throw new Error('Forbidden: You can only delete your own sessions.');
    }

    if (['live'].includes(mock.status)) {
      throw new Error('Cannot delete an ongoing live session.');
    }

    const { error } = await supabase.from('mocks').delete().eq('id', id);
    if (error) {
      console.error('[MockService.deleteMock] Error:', error);
      throw new Error(error.message || 'Failed to delete session.');
    }

    return { success: true };
  }

  /**
   * Submit mock test for Admin review (Expert Action).
   */
  static async submitMockForReview(id: string, expertId: string) {
    const supabase = getAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) {
      const err: any = new Error('Mock test not found.');
      err.statusCode = 404;
      throw err;
    }
    if (mock.created_by !== expertId) {
      const err: any = new Error('Unauthorized to submit this mock.');
      err.statusCode = 403;
      throw err;
    }

    if (mock.session_type === 'quiz') {
      const err: any = new Error(
        'Quiz sessions are direct-published and do not require administrative review.'
      );
      err.statusCode = 409;
      throw err;
    }

    if (!['draft', 'rejected'].includes(mock.status)) {
      const err: any = new Error(
        `Only draft or rejected mocks can be submitted for review. Current status: ${mock.status}`
      );
      err.statusCode = 409;
      throw err;
    }

    const newStatus: MockStatus =
      mock.status === 'rejected' ? 'resubmitted' : 'ready_for_review';
    const notes =
      newStatus === 'resubmitted'
        ? 'Resubmitted for Admin review after revisions.'
        : 'Submitted for Admin approval by expert.';

    // Update status
    await supabase.from('mocks').update({ status: newStatus }).eq('id', id);

    // Record workflow entry
    await supabase.from('mock_workflows').insert({
      mock_id: id,
      from_status: mock.status,
      to_status: newStatus,
      changed_by: expertId,
      user_role: 'expert',
      notes,
    });

    return { status: 'success', newStatus };
  }

  /**
   * Approve an Expert-created mock test (Admin Action).
   */
  static async approveMock(id: string, adminId: string) {
    const supabase = getAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Mock test not found.');

    if (mock.session_type === 'quiz') {
      const err: any = new Error(
        'Quiz sessions are direct-published and do not require administrative approval.'
      );
      err.statusCode = 409;
      throw err;
    }

    if (
      !['ready_for_review', 'resubmitted', 'draft', 'pending_review'].includes(
        mock.status
      )
    ) {
      throw new Error(
        `Mock is not in a reviewable status. Current status: ${mock.status}`
      );
    }

    // Determine final approved status (scheduled or live if date is instant/now)
    let newStatus: MockStatus = 'approved';
    if (mock.schedule) {
      if (mock.schedule.exam_type === 'instant') {
        newStatus = 'live';
      } else if (mock.schedule.exam_date && mock.schedule.start_time) {
        const schedTime = new Date(
          `${mock.schedule.exam_date}T${mock.schedule.start_time}:00`
        ).getTime();
        newStatus = schedTime <= Date.now() ? 'live' : 'scheduled';
      }
    }

    // Update status and clear rejection fields
    await supabase
      .from('mocks')
      .update({
        status: newStatus,
        rejection_reason: null,
        rejection_instruction: null,
        rejection_priority: null,
        rejection_category: null,
        rejection_notes: null,
        published_at: new Date().toISOString(),
      })
      .eq('id', id);

    // Workflow audit log
    await supabase.from('mock_workflows').insert({
      mock_id: id,
      from_status: mock.status,
      to_status: newStatus,
      changed_by: adminId,
      user_role: 'admin',
      notes: `Admin approved mock test. Transitioned status to: ${newStatus}`,
    });

    return { status: 'success', newStatus };
  }

  /**
   * Reject an Expert-created mock test with feedback (Admin Action).
   */
  static async rejectMock(
    id: string,
    adminId: string,
    feedback: {
      reason: string;
      instruction?: string;
      priority?: string;
      category?: string;
      notes?: string;
    }
  ) {
    const supabase = getAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Mock test not found.');

    if (mock.session_type === 'quiz') {
      throw new Error(
        'Quiz sessions cannot be placed in the mock approval queue.'
      );
    }

    if (
      !['ready_for_review', 'resubmitted', 'draft', 'pending_review'].includes(
        mock.status
      )
    ) {
      throw new Error(
        `Mock is not in a reviewable status. Current status: ${mock.status}`
      );
    }

    const newStatus: MockStatus = 'rejected';

    await supabase
      .from('mocks')
      .update({
        status: newStatus,
        rejection_reason: feedback.reason,
        rejection_instruction: feedback.instruction || null,
        rejection_priority: feedback.priority || 'Medium',
        rejection_category: feedback.category || 'General',
        rejection_notes: feedback.notes || null,
      })
      .eq('id', id);

    // Workflow audit log
    await supabase.from('mock_workflows').insert({
      mock_id: id,
      from_status: mock.status,
      to_status: newStatus,
      changed_by: adminId,
      user_role: 'admin',
      notes: `Rejected by Admin. Reason: ${feedback.reason}`,
    });

    return { status: 'success', newStatus };
  }

  /**
   * Count of mocks waiting for Admin review.
   */
  static async getPendingApprovalsCount(): Promise<number> {
    const supabase = getAdminClient();
    const { count, error } = await supabase
      .from('mocks')
      .select('*', { count: 'exact', head: true })
      .in('status', ['ready_for_review', 'resubmitted']);

    if (error) return 0;
    return count || 0;
  }
}
