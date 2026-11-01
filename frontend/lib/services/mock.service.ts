// lib/services/mock.service.ts
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { LiveMock, MockStatus, MockWorkflow } from '@/types/mock';

export class MockService {
  /**
   * Fetch list of mock tests filtered by status, creator, or target audience.
   */
  static async getMocksList(params: {
    role?: string;
    userId?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const supabase = createAdminClient();
    const page = params.page || 1;
    const limit = params.limit || 10;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('mocks')
      .select(
        `
        *,
        creator:users!created_by(id, email),
        schedule:mock_schedules(*),
        questions:mock_questions(count)
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    // Filter by user role ownership
    if (params.role === 'expert' && params.userId) {
      query = query.eq('created_by', params.userId);
    }

    // Filter by status
    if (params.status && params.status !== 'all') {
      if (params.status === 'pending_review') {
        query = query.in('status', ['ready_for_review', 'resubmitted']);
      } else {
        query = query.eq('status', params.status);
      }
    }

    // Search query
    if (params.search) {
      query = query.or(
        `title.ilike.%${params.search}%,mock_code.ilike.%${params.search}%`
      );
    }

    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) {
      console.error('[MockService.getMocksList] Error:', error);
      throw new Error(error.message);
    }

    return {
      mocks: (data || []) as any[],
      total: count || 0,
      page,
      limit,
      totalPages: Math.ceil((count || 0) / limit),
    };
  }

  /**
   * Fetch a single Live Mock by ID with all relations (Schedule, Rules, Registration, Queue Items).
   */
  static async getMockById(id: string): Promise<LiveMock | null> {
    const supabase = createAdminClient();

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

    if (error || !mock) {
      console.error('[MockService.getMockById] Error:', error);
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
   * Create a new Live Mock with full schedule, rules, and questions.
   */
  static async createMock(payload: {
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
    created_by: string;
    owner_role: string;
  }) {
    const supabase = createAdminClient();
    const mockCode = `LMCK-${Date.now().toString().slice(-6)}`;

    // Validate minimum 10 questions rule
    const questionIds = Array.from(new Set(payload.question_ids || []));
    if (questionIds.length < 10) {
      throw new Error(`A minimum of 10 questions is required to schedule a Live Mock (Provided: ${questionIds.length}).`);
    }

    // Status Assignment: Admin -> approved/scheduled, Expert -> ready_for_review
    const initialStatus: MockStatus = payload.status || (payload.owner_role === 'admin' ? 'approved' : 'ready_for_review');

    const { data: mock, error } = await supabase
      .from('mocks')
      .insert({
        mock_code: mockCode,
        title: payload.title,
        description: payload.description || null,
        created_by: payload.created_by,
        owner_role: payload.owner_role,
        status: initialStatus,
        mock_type: (payload.mock_type as any) || 'full_length',
        duration_seconds: (payload.est_duration_mins || 60) * 60,
        est_duration_mins: payload.est_duration_mins || 60,
        total_marks: payload.total_marks || 100,
        negative_marks: payload.negative_marks || 0,
        instructions: payload.instructions || null,
        language: payload.language || 'Bengali',
        target_role: (payload.target_role as any) || 'all',
        visibility: (payload.visibility as any) || 'public',
      })
      .select()
      .single();

    if (error || !mock) {
      console.error('[MockService.createMock] Error:', error);
      throw new Error(error?.message || 'Failed to create mock test.');
    }

    // Insert questions into mock_questions with preserved question_order
    if (questionIds.length > 0) {
      const questionRows = questionIds.map((qId, idx) => ({
        mock_id: mock.id,
        question_id: qId,
        question_order: idx + 1,
        marks_override: Number(payload.total_marks ? (payload.total_marks / questionIds.length).toFixed(2) : 1),
        negative_marks_override: Number(payload.negative_marks || 0),
      }));

      const { error: qErr } = await supabase.from('mock_questions').insert(questionRows);
      if (qErr) {
        console.error('[MockService.createMock] mock_questions error:', qErr);
      }
    }

    // Create schedule record
    const schedDate = payload.schedule?.exam_date || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const startTime = payload.schedule?.start_time || '10:00';
    const startIso = new Date(`${schedDate}T${startTime}:00`).toISOString();

    await supabase.from('mock_schedules').insert({
      mock_id: mock.id,
      scheduled_start: startIso,
      scheduled_end: new Date(new Date(startIso).getTime() + (payload.est_duration_mins || 60) * 60 * 1000).toISOString(),
      exam_type: 'scheduled',
      exam_date: schedDate,
      start_time: startTime,
      duration_mins: payload.est_duration_mins || 60,
      grace_time_mins: payload.schedule?.grace_time_mins || 10,
    });

    // Create default rules and security record
    await supabase.from('mock_rules_and_security').insert({
      mock_id: mock.id,
    });

    // Create default registration record
    await supabase.from('mock_registrations').insert({
      mock_id: mock.id,
    });

    // Add initial workflow audit entry
    await supabase.from('mock_workflows').insert({
      mock_id: mock.id,
      from_status: null,
      to_status: initialStatus,
      changed_by: payload.created_by,
      user_role: payload.owner_role,
      notes: `Mock session created with ${questionIds.length} questions. Status: ${initialStatus}.`,
    });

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
    const supabase = createAdminClient();

    // 1. Fetch current mock to verify status and authorization
    const currentMock = await this.getMockById(id);
    if (!currentMock) throw new Error('Mock test not found.');

    if (
      payload.user_role === 'expert' &&
      !['draft', 'rejected'].includes(currentMock.status)
    ) {
      throw new Error(
        `Experts can only edit mocks in 'draft' or 'rejected' status. Current status: ${currentMock.status}`
      );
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

    return this.getMockById(id);
  }

  /**
   * Submit mock test for Admin review (Expert Action).
   */
  static async submitMockForReview(id: string, expertId: string) {
    const supabase = createAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Mock test not found.');
    if (mock.created_by !== expertId)
      throw new Error('Unauthorized to submit this mock.');

    if (!['draft', 'rejected'].includes(mock.status)) {
      throw new Error(
        `Only draft or rejected mocks can be submitted for review. Current status: ${mock.status}`
      );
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
    const supabase = createAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Mock test not found.');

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
    const supabase = createAdminClient();
    const mock = await this.getMockById(id);
    if (!mock) throw new Error('Mock test not found.');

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
    const supabase = createAdminClient();
    const { count, error } = await supabase
      .from('mocks')
      .select('*', { count: 'exact', head: true })
      .in('status', ['ready_for_review', 'resubmitted']);

    if (error) return 0;
    return count || 0;
  }
}
