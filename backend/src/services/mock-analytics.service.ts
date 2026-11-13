// src/services/mock-analytics.service.ts
import { getAdminClient } from '../config/supabase';
import { MockService } from './mock.service';

export interface MockAnalyticsOptions {
  role?: 'admin' | 'expert';
  maskCandidatePii?: boolean;
}

function maskEmailAddress(email: string): string {
  const [local, domain] = String(email || '').split('@');
  if (!local) return '***';
  return `${local.slice(0, 2)}***@${domain || 'domain.com'}`;
}

export class MockAnalyticsService {
  /**
   * Compute comprehensive session-type-aware analytics for a Mock or Quiz session
   * strictly from canonical PostgreSQL tables (mocks, session_registrations,
   * test_sessions, test_results, test_answers, mock_questions).
   */
  static async getMockAnalytics(sessionId: string, options?: MockAnalyticsOptions) {
    const supabase = getAdminClient();

    const rawSession = await MockService.getMockById(sessionId);
    if (!rawSession) {
      const err: any = new Error('Session not found.');
      err.statusCode = 404;
      throw err;
    }

    const sessionType: 'mock' | 'quiz' =
      rawSession.session_type === 'quiz' ? 'quiz' : 'mock';

    // Normalize 1:1 relations that PostgREST may return as arrays or objects
    const normalizedSchedule = Array.isArray((rawSession as any).schedule)
      ? (rawSession as any).schedule[0] || null
      : rawSession.schedule || null;

    const sessionMeta = {
      ...rawSession,
      session_type: sessionType,
      schedule: normalizedSchedule,
    };

    const maskPii = Boolean(
      options?.maskCandidatePii ?? options?.role === 'expert'
    );

    // 1. Registered candidates for this session
    const { data: registrationRows } = await supabase
      .from('session_registrations')
      .select('user_id, status, registered_at')
      .eq('mock_id', rawSession.id);

    const registeredUserIds = new Set(
      (registrationRows || [])
        .filter((r: any) => r?.user_id && r.status !== 'cancelled' && r.status !== 'rejected')
        .map((r: any) => r.user_id)
    );
    const totalRegistered = registeredUserIds.size;

    // 2. Test sessions for this session (attempts + submitted results + candidate profiles)
    const { data: testSessions } = await supabase
      .from('test_sessions')
      .select(`
        id,
        user_id,
        status,
        score,
        accuracy,
        time_spent_seconds,
        started_at,
        submitted_at,
        created_at,
        results:test_results(*),
        user:users!user_id(id, email, user_profiles(first_name, last_name, display_name))
      `)
      .eq('mock_id', rawSession.id)
      .order('submitted_at', { ascending: false, nullsFirst: false });

    const sessions = testSessions || [];
    const testSessionIds = sessions.map((s: any) => s.id).filter(Boolean);

    const completedStatuses = new Set(['submitted', 'expired', 'force_submitted']);
    const startedStatuses = new Set([
      'active',
      'paused',
      'submitted',
      'expired',
      'force_submitted',
      'abandoned',
    ]);
    const pendingStatuses = new Set(['created', 'active', 'paused']);

    const completedSessions = sessions.filter((s: any) =>
      completedStatuses.has(String(s.status || '').toLowerCase())
    );
    const startedSessions = sessions.filter((s: any) =>
      startedStatuses.has(String(s.status || '').toLowerCase())
    );
    const pendingSessions = sessions.filter((s: any) =>
      pendingStatuses.has(String(s.status || '').toLowerCase())
    );

    // Distinct participants (from attempts + live control room joins if any)
    const { data: crSessions } = await supabase
      .from('control_room_sessions')
      .select('user_id')
      .eq('mock_id', rawSession.id);

    const participantUserIds = new Set<string>();
    sessions.forEach((s: any) => {
      if (s?.user_id) participantUserIds.add(s.user_id);
    });
    (crSessions || []).forEach((cs: any) => {
      if (cs?.user_id) participantUserIds.add(cs.user_id);
    });

    const totalParticipants = participantUserIds.size;
    const startedAttempts = startedSessions.length;
    const completedParticipants = completedSessions.length;
    const pendingAttempts = pendingSessions.length;
    const completionRate =
      startedAttempts > 0
        ? Number(((completedParticipants / startedAttempts) * 100).toFixed(2))
        : 0;

    // Effective total marks: explicit session total_marks if > 0, else sum of question marks
    const computedQuestionMarks = (rawSession.questions || []).reduce((sum: number, mq: any) => {
      const m = mq.marks_override ?? mq.question?.marks ?? 0;
      return sum + Number(m || 0);
    }, 0);
    const effectiveTotalMarks =
      Number(rawSession.total_marks || 0) > 0
        ? Number(rawSession.total_marks)
        : computedQuestionMarks > 0
        ? computedQuestionMarks
        : null;

    // Evaluated scores & accuracies across completed sessions
    const getNormalizedResult = (s: any) =>
      Array.isArray(s.results) ? s.results[0] || null : s.results || null;

    const scoredEntries = completedSessions
      .map((s: any) => {
        const res = getNormalizedResult(s);
        const rawScore =
          res?.score !== undefined && res?.score !== null
            ? Number(res.score)
            : s.score !== undefined && s.score !== null
            ? Number(s.score)
            : null;
        const rawAccuracy =
          res?.accuracy !== undefined && res?.accuracy !== null
            ? Number(res.accuracy)
            : s.accuracy !== undefined && s.accuracy !== null
            ? Number(s.accuracy)
            : null;
        return { rawScore, rawAccuracy };
      });

    const validScores = scoredEntries
      .map((e) => e.rawScore)
      .filter((v): v is number => v !== null && !Number.isNaN(v));

    const validAccuracies = scoredEntries
      .map((e) => e.rawAccuracy)
      .filter((v): v is number => v !== null && !Number.isNaN(v));

    const validTimes = completedSessions
      .map((s: any) =>
        s.time_spent_seconds !== undefined && s.time_spent_seconds !== null
          ? Number(s.time_spent_seconds)
          : null
      )
      .filter((v): v is number => v !== null && !Number.isNaN(v) && v >= 0);

    const hasEvaluatedScores = validScores.length > 0;
    const highestScore = hasEvaluatedScores
      ? Number(Math.max(...validScores).toFixed(2))
      : null;
    const lowestScore = hasEvaluatedScores
      ? Number(Math.min(...validScores).toFixed(2))
      : null;
    const avgScore = hasEvaluatedScores
      ? Number(
          (validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(2)
        )
      : null;

    const avgAccuracy =
      validAccuracies.length > 0
        ? Number(
            (
              validAccuracies.reduce((a, b) => a + b, 0) / validAccuracies.length
            ).toFixed(2)
          )
        : null;

    const avgTimeSpentSecs =
      validTimes.length > 0
        ? Math.round(validTimes.reduce((a, b) => a + b, 0) / validTimes.length)
        : null;

    const passingPctThreshold = Number(rawSession.passing_percentage || 33);
    const passPercentage =
      hasEvaluatedScores && effectiveTotalMarks !== null && effectiveTotalMarks > 0
        ? Number(
            (
              (validScores.filter(
                (scoreVal) =>
                  scoreVal >= (effectiveTotalMarks * passingPctThreshold) / 100
              ).length /
                validScores.length) *
              100
            ).toFixed(2)
          )
        : null;

    // 3. Question-Wise Analytics strictly scoped to THIS session's test_sessions
    const { data: qAnalyticsRows } = await supabase
      .from('mock_question_analytics')
      .select(`
        *,
        question:questions(question_code, statement, question_type, marks)
      `)
      .eq('mock_id', rawSession.id);

    let sessionAnswers: any[] = [];
    if (testSessionIds.length > 0) {
      const { data: fetchedAnswers } = await supabase
        .from('test_answers')
        .select('session_id, question_id, is_correct, time_spent_seconds, selected_option_ids')
        .in('session_id', testSessionIds);
      sessionAnswers = fetchedAnswers || [];
    }

    const answersByQuestionId = new Map<string, any[]>();
    for (const ans of sessionAnswers) {
      if (!ans?.question_id) continue;
      if (!answersByQuestionId.has(ans.question_id)) {
        answersByQuestionId.set(ans.question_id, []);
      }
      answersByQuestionId.get(ans.question_id)!.push(ans);
    }

    const storedAnalyticsByQId = new Map<string, any>();
    for (const qa of qAnalyticsRows || []) {
      if (qa?.question_id) storedAnalyticsByQId.set(qa.question_id, qa);
    }

    const questionAnalytics = (rawSession.questions || [])
      .filter((mq: any) => Boolean(mq?.question))
      .map((mq: any) => {
        const stored = storedAnalyticsByQId.get(mq.question_id);
        const ansList = answersByQuestionId.get(mq.question_id) || [];

        // Reconcile persisted answers scoped strictly to this session's attempts
        const answeredRows = ansList.filter(
          (a) =>
            a.is_correct !== null &&
            a.is_correct !== undefined &&
            (!Array.isArray(a.selected_option_ids) || a.selected_option_ids.length > 0)
        );
        const correctCount = answeredRows.filter((a) => a.is_correct === true).length;
        const incorrectCount = answeredRows.filter((a) => a.is_correct === false).length;
        const attemptCount = correctCount + incorrectCount;

        const baseDenominator =
          completedParticipants > 0
            ? Math.max(completedParticipants, attemptCount)
            : Math.max(startedAttempts, attemptCount);
        const unansweredCount =
          baseDenominator > 0 ? Math.max(0, baseDenominator - attemptCount) : 0;

        if (stored && attemptCount === 0 && Number(stored.attempt_count || 0) > 0) {
          return {
            ...stored,
            question: stored.question || mq.question,
            correct_count: Math.round(
              (Number(stored.attempt_count || 0) * Number(stored.correct_pct || 0)) / 100
            ),
            incorrect_count: Math.round(
              (Number(stored.attempt_count || 0) * Number(stored.wrong_pct || 0)) / 100
            ),
            unanswered_count: 0,
          };
        }

        const correctPct =
          baseDenominator > 0 ? Number(((correctCount / baseDenominator) * 100).toFixed(2)) : 0;
        const wrongPct =
          baseDenominator > 0 ? Number(((incorrectCount / baseDenominator) * 100).toFixed(2)) : 0;
        const skippedPct =
          baseDenominator > 0
            ? Number(((unansweredCount / baseDenominator) * 100).toFixed(2))
            : 0;

        const timedRows = ansList.filter(
          (a) => a.time_spent_seconds !== null && a.time_spent_seconds !== undefined
        );
        const avgTimeSecs =
          timedRows.length > 0
            ? Number(
                (
                  timedRows.reduce((acc, row) => acc + Number(row.time_spent_seconds || 0), 0) /
                  timedRows.length
                ).toFixed(1)
              )
            : 0;

        return {
          id: mq.id,
          mock_id: rawSession.id,
          question_id: mq.question_id,
          version: 1,
          question: mq.question,
          attempt_count: attemptCount,
          correct_count: correctCount,
          incorrect_count: incorrectCount,
          unanswered_count: unansweredCount,
          correct_pct: correctPct,
          wrong_pct: wrongPct,
          skipped_pct: skippedPct,
          avg_time_secs: avgTimeSecs,
          difficulty_score: 0,
          discrimination_index: 0,
          quality_score: 100,
          flags: null,
          created_at: rawSession.created_at,
        };
      });

    // 4. Candidate-Wise Results & Top Performers (PII masked when requested / Expert role)
    const answersBySessionId = new Map<string, any[]>();
    for (const ans of sessionAnswers) {
      if (!ans?.session_id) continue;
      if (!answersBySessionId.has(ans.session_id)) {
        answersBySessionId.set(ans.session_id, []);
      }
      answersBySessionId.get(ans.session_id)!.push(ans);
    }

    const totalSessionQuestions = (rawSession.questions || []).length;

    const candidateResults = sessions.map((s: any) => {
      const res = getNormalizedResult(s);
      const userObj = Array.isArray(s.user) ? s.user[0] : s.user;
      const profileObj = Array.isArray(userObj?.user_profiles)
        ? userObj.user_profiles[0]
        : userObj?.user_profiles;

      const rawEmail = userObj?.email || '';
      const rawName =
        profileObj?.display_name ||
        [profileObj?.first_name, profileObj?.last_name].filter(Boolean).join(' ').trim() ||
        '';
      const studentCode = `STU-${String(s.user_id || '').slice(0, 6).toUpperCase()}`;

      const safeName = maskPii
        ? rawEmail
          ? `${rawEmail.slice(0, 2)}***`
          : `Candidate #${String(s.user_id || '').slice(0, 4).toUpperCase()}`
        : rawName || (rawEmail ? rawEmail.split('@')[0] : studentCode);

      const safeEmail = maskPii
        ? rawEmail
          ? maskEmailAddress(rawEmail)
          : '***'
        : rawEmail;

      const sessAns = answersBySessionId.get(s.id) || [];
      const fallbackCorrect = sessAns.filter((a) => a.is_correct === true).length;
      const fallbackIncorrect = sessAns.filter(
        (a) =>
          a.is_correct === false &&
          (!Array.isArray(a.selected_option_ids) || a.selected_option_ids.length > 0)
      ).length;

      const correctAnswers =
        res?.correct_answers !== undefined && res?.correct_answers !== null
          ? Number(res.correct_answers)
          : sessAns.length > 0
          ? fallbackCorrect
          : null;
      const incorrectAnswers =
        res?.incorrect_answers !== undefined && res?.incorrect_answers !== null
          ? Number(res.incorrect_answers)
          : sessAns.length > 0
          ? fallbackIncorrect
          : null;
      const unansweredQuestions =
        res?.unanswered_questions !== undefined && res?.unanswered_questions !== null
          ? Number(res.unanswered_questions)
          : sessAns.length > 0 && totalSessionQuestions > 0
          ? Math.max(0, totalSessionQuestions - fallbackCorrect - fallbackIncorrect)
          : null;

      const scoreVal =
        res?.score !== undefined && res?.score !== null
          ? Number(res.score)
          : s.score !== undefined && s.score !== null
          ? Number(s.score)
          : null;

      const accuracyVal =
        res?.accuracy !== undefined && res?.accuracy !== null
          ? Number(res.accuracy)
          : s.accuracy !== undefined && s.accuracy !== null
          ? Number(s.accuracy)
          : null;

      const percentageVal =
        res?.percentage !== undefined && res?.percentage !== null
          ? Number(res.percentage)
          : scoreVal !== null && effectiveTotalMarks && effectiveTotalMarks > 0
          ? Number(((scoreVal / effectiveTotalMarks) * 100).toFixed(2))
          : null;

      return {
        sessionId: s.id,
        userId: maskPii ? studentCode : s.user_id,
        name: safeName,
        email: safeEmail,
        studentCode,
        status: s.status,
        score: scoreVal,
        maxMarks: effectiveTotalMarks,
        percentage: percentageVal,
        accuracy: accuracyVal,
        correctAnswers,
        incorrectAnswers,
        unansweredQuestions,
        timeSpentSeconds:
          s.time_spent_seconds !== undefined && s.time_spent_seconds !== null
            ? Number(s.time_spent_seconds)
            : null,
        startedAt: s.started_at || null,
        submittedAt: s.submitted_at || null,
      };
    });

    const topPerformers = [...candidateResults]
      .filter((c) => completedStatuses.has(String(c.status || '').toLowerCase()) && c.score !== null)
      .sort((a, b) => Number(b.score ?? 0) - Number(a.score ?? 0))
      .slice(0, 10);

    return {
      sessionType,
      mock: sessionMeta,
      summary: {
        sessionType,
        totalRegistered,
        totalParticipants,
        startedAttempts,
        completedParticipants,
        pendingAttempts,
        completionRate,
        hasEvaluatedScores,
        evaluatedAttemptsCount: validScores.length,
        totalMarks: effectiveTotalMarks,
        highestScore,
        lowestScore,
        avgScore,
        avgAccuracy,
        avgTimeSpentSecs,
        passPercentage,
      },
      questionAnalytics,
      candidateResults,
      topPerformers,
    };
  }
}
