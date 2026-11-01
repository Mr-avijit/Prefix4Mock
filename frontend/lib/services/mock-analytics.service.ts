// lib/services/mock-analytics.service.ts
import { createAdminClient } from '@/lib/supabase/server';
import { MockService } from './mock.service';

export class MockAnalyticsService {
  /**
   * Compute comprehensive analytics for a Live Mock based on actual database session data.
   */
  static async getMockAnalytics(mockId: string) {
    const supabase = createAdminClient();

    const mock = await MockService.getMockById(mockId);
    if (!mock) throw new Error('Live mock test not found.');

    // 1. Fetch test results for this mock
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
        results:test_results(*)
      `)
      .eq('mock_id', mock.id);

    const sessions = testSessions || [];
    const completedSessions = sessions.filter(s => s.status === 'submitted' || s.status === 'expired' || s.status === 'force_submitted');

    // Calculate core metrics
    const totalParticipants = sessions.length;
    const completedParticipants = completedSessions.length;
    const scores = completedSessions.map(s => Number(s.score || 0));
    
    const highestScore = scores.length > 0 ? Math.max(...scores) : 0;
    const lowestScore = scores.length > 0 ? Math.min(...scores) : 0;
    const avgScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    
    const accuracies = completedSessions.map(s => Number(s.accuracy || 0));
    const avgAccuracy = accuracies.length > 0 ? accuracies.reduce((a, b) => a + b, 0) / accuracies.length : 0;

    const times = completedSessions.map(s => Number(s.time_spent_seconds || 0));
    const avgTimeSpentSecs = times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 0;

    // Passing threshold rate
    const passingScore = (mock.total_marks * (mock.passing_percentage || 33)) / 100;
    const passedCount = completedSessions.filter(s => Number(s.score || 0) >= passingScore).length;
    const passPercentage = completedParticipants > 0 ? (passedCount / completedParticipants) * 100 : 0;

    // 2. Question-Wise Analytics
    const { data: qAnalytics } = await supabase
      .from('mock_question_analytics')
      .select(`
        *,
        question:questions(question_code, statement, question_type, marks)
      `)
      .eq('mock_id', mock.id);

    // If mock question analytics don't exist yet, derive from test_answers
    let questionAnalytics = qAnalytics || [];
    if (questionAnalytics.length === 0 && mock.questions && mock.questions.length > 0) {
      // Calculate on-the-fly from test_answers
      const questionMap: Record<string, any> = {};

      for (const mq of mock.questions) {
        if (!mq.question) continue;

        const { data: answers } = await supabase
          .from('test_answers')
          .select('is_correct, time_spent_seconds')
          .eq('question_id', mq.question_id);

        const ansList = answers || [];
        const total = ansList.length;
        const correct = ansList.filter(a => a.is_correct).length;
        const wrong = total - correct;

        const correctPct = total > 0 ? (correct / total) * 100 : 0;
        const wrongPct = total > 0 ? (wrong / total) * 100 : 0;
        const avgTime = total > 0 ? ansList.reduce((acc, curr) => acc + (curr.time_spent_seconds || 0), 0) / total : 0;

        questionMap[mq.question_id] = {
          id: mq.id,
          mock_id: mock.id,
          question_id: mq.question_id,
          question: mq.question,
          attempt_count: total,
          correct_pct: Number(correctPct.toFixed(2)),
          wrong_pct: Number(wrongPct.toFixed(2)),
          skipped_pct: total > 0 ? Number((100 - correctPct - wrongPct).toFixed(2)) : 100,
          avg_time_secs: Number(avgTime.toFixed(1)),
          quality_score: 100,
        };
      }

      questionAnalytics = Object.values(questionMap);
    }

    return {
      mock,
      summary: {
        totalParticipants,
        completedParticipants,
        highestScore: Number(highestScore.toFixed(2)),
        lowestScore: Number(lowestScore.toFixed(2)),
        avgScore: Number(avgScore.toFixed(2)),
        avgAccuracy: Number(avgAccuracy.toFixed(2)),
        avgTimeSpentSecs: Math.round(avgTimeSpentSecs),
        passPercentage: Number(passPercentage.toFixed(2)),
      },
      questionAnalytics,
      topPerformers: completedSessions
        .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
        .slice(0, 10),
    };
  }
}
