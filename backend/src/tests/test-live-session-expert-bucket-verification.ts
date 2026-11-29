import { prisma } from '../config/prisma';
import { MockService } from '../services/mock.service';
import { ReservationConflictError } from '../services/reservation.service';

async function runVerification() {
  console.log('========================================================================');
  console.log('  LIVE SESSION ANALYTICS & EXPERT MOCK BUCKET VERIFICATION TEST');
  console.log('========================================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, message: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`  [PASS] ${message}`);
    } else {
      console.error(`  [FAIL] ${message}`);
      throw new Error(`Assertion failed: ${message}`);
    }
  }

  try {
    // -------------------------------------------------------------
    // Test 1: Verify Analytics Overview Summary Calculation & Trend
    // -------------------------------------------------------------
    console.log('[Test 1] Testing MockService.getSessionDashboardSummary()...');
    const response = await MockService.getSessionDashboardSummary(
      '00000000-0000-0000-0000-000000000000',
      {
        role: 'admin',
        date_range: 'all',
      }
    );

    const summary = response.summary;
    assert(response.success === true, 'Response success flag is true');
    assert(typeof summary.totalSessions === 'number', 'totalSessions is a valid number');
    assert(typeof summary.scheduledSessions === 'number', 'scheduledSessions is a valid number');
    assert(typeof summary.liveSessions === 'number', 'liveSessions is a valid number');
    assert(typeof summary.completedSessions === 'number', 'completedSessions is a valid number');
    assert(typeof summary.totalParticipants === 'number', 'totalParticipants is a valid number');
    assert(typeof summary.avgCompletionRate === 'number', 'avgCompletionRate is a valid number');
    assert(typeof summary.globalPendingApprovals === 'number', 'globalPendingApprovals is a valid number');
    assert(Array.isArray(summary.trend), 'Trend series is an array');
    console.log(`    Total Sessions in DB: ${summary.totalSessions}`);
    console.log(`    Global Pending Approvals: ${summary.globalPendingApprovals}`);
    console.log(`    Total Distinct Participants: ${summary.totalParticipants}`);
    console.log(`    Avg Completion Rate: ${summary.avgCompletionRate}%\n`);

    // -------------------------------------------------------------
    // Test 2: Verify Expert Mock Query & Rejection Fields Mapping
    // -------------------------------------------------------------
    console.log('[Test 2] Testing MockService.getMocksList with creator_scope: "expert"...');
    const expertMocks = await MockService.getMocksList({
      role: 'admin',
      creator_scope: 'expert',
      status: 'all',
      page: 1,
      limit: 10,
      date_range: 'all',
    });

    assert(Array.isArray(expertMocks.mocks), 'Expert mocks returns an array');
    assert(typeof expertMocks.total === 'number', 'Expert mocks total count returned');
    console.log(`    Found ${expertMocks.total} total expert mocks in database.`);

    if (expertMocks.mocks.length > 0) {
      const firstMock = expertMocks.mocks[0];
      assert(firstMock.owner_role === 'expert', 'First mock has owner_role: "expert"');
      assert('rejection_instruction' in firstMock, 'rejection_instruction field mapped on mock item');
      assert('rejection_priority' in firstMock, 'rejection_priority field mapped on mock item');
      assert('rejection_category' in firstMock, 'rejection_category field mapped on mock item');
      assert('rejection_notes' in firstMock, 'rejection_notes field mapped on mock item');
    }
    console.log('    Expert list filter and rejection fields successfully verified.\n');

    // -------------------------------------------------------------
    // Test 3: Verify getMockById Rich Question & Option Serialization
    // -------------------------------------------------------------
    console.log('[Test 3] Testing MockService.getMockById enrichment...');
    const sampleMock = await prisma.mocks.findFirst({
      where: { owner_role: 'expert' },
      include: { mock_questions: { include: { questions: { include: { question_options: true } } } } },
    });

    if (sampleMock) {
      const enriched = await MockService.getMockById(sampleMock.id);
      assert(enriched.id === sampleMock.id, 'Retrieved mock by id');
      assert(Array.isArray(enriched.questions), 'Enriched mock has questions array');
      if (enriched.questions && enriched.questions.length > 0) {
        const q0 = enriched.questions[0].question;
        assert(typeof q0?.statement === 'string', 'Question statement is string');
        assert(Array.isArray(q0?.options), 'Question options is an array');
        if (q0?.options && q0.options.length > 0) {
          const opt0 = q0.options[0];
          assert(typeof opt0.is_correct === 'boolean', 'Option is_correct is boolean');
          assert('option_image_url' in opt0, 'Option option_image_url is mapped');
        }
      }
      console.log(`    Mock ${sampleMock.id} enriched question options verified.\n`);
    } else {
      console.log('    No existing expert mock with questions found in DB, skipping direct read.\n');
    }

    // -------------------------------------------------------------
    // Test 4: Approval Invariant — Reject Session with Rejected Questions
    // -------------------------------------------------------------
    console.log('[Test 4] Testing Mock Approval Safety Invariant (Prevent Approval with Rejected Questions)...');
    const testAdmin = await prisma.public_users.findFirst({
      where: { user_roles: { some: { roles: { name: 'admin' } } } },
    }) || (await prisma.public_users.findFirst());

    const testExpert = await prisma.public_users.findFirst({
      where: { user_roles: { some: { roles: { name: 'expert' } } } },
    }) || (await prisma.public_users.findFirst());

    if (!testAdmin || !testExpert) {
      console.log('    No users in DB, skipping lifecycle creation.');
    } else {
      const lang = await prisma.languages.findFirst();
      const diff = await prisma.difficulties.findFirst();
      if (!lang || !diff) {
        throw new Error('Language or Difficulty not found in DB');
      }

      // 1. Create a question in 'rejected' status
      const rejectedQuestion = await prisma.questions.create({
        data: {
          question_code: `TEST-REJ-${Date.now().toString().slice(-6)}`,
          statement: 'Test Rejected Question for Safety Invariant',
          question_type: 'single_choice',
          marks: 2,
          negative_marks: 0.5,
          status: 'rejected',
          users: { connect: { id: testExpert.id } },
          languages: { connect: { id: lang.id } },
          difficulties: { connect: { id: diff.id } },
          question_options: {
            create: [
              { option_key: 'A', option_text: 'Option A', is_correct: true, sort_order: 1 },
              { option_key: 'B', option_text: 'Option B', is_correct: false, sort_order: 2 },
            ],
          },
        },
      });

      // 2. Create a pending question
      const pendingQuestion = await prisma.questions.create({
        data: {
          question_code: `TEST-PEN-${Date.now().toString().slice(-6)}`,
          statement: 'Test Pending Question for Auto-Approval Invariant',
          question_type: 'single_choice',
          marks: 2,
          negative_marks: 0.5,
          status: 'pending_review',
          users: { connect: { id: testExpert.id } },
          languages: { connect: { id: lang.id } },
          difficulties: { connect: { id: diff.id } },
          question_options: {
            create: [
              { option_key: 'A', option_text: 'Option 1', is_correct: true, sort_order: 1 },
              { option_key: 'B', option_text: 'Option 2', is_correct: false, sort_order: 2 },
            ],
          },
        },
      });

      // 3. Create test expert mock
      const testMock = await prisma.mocks.create({
        data: {
          mock_code: `EXP-TEST-${Date.now().toString().slice(-6)}`,
          title: 'Automated Expert Verification Mock Session',
          description: 'Testing approval safety invariants and rejection feedback',
          created_by: testExpert.id,
          owner_role: 'expert',
          status: 'pending_review',
          mock_type: 'speed',
          session_type: 'mock',
          duration_seconds: 3600,
          est_duration_mins: 60,
          total_marks: 4,
          negative_marks: 1,
          passing_percentage: 50,
          difficulty_level: 'Medium',
          language: 'English',
          target_role: 'student',
          visibility: 'public',
        },
      });

      // Link both questions
      await prisma.mock_questions.createMany({
        data: [
          { mock_id: testMock.id, question_id: rejectedQuestion.id, question_order: 1 },
          { mock_id: testMock.id, question_id: pendingQuestion.id, question_order: 2 },
        ],
      });

      // Test 4a: approveMock MUST throw ReservationConflictError because question 1 is rejected
      let threwConflict = false;
      try {
        await MockService.approveMock(testMock.id, testAdmin.id);
      } catch (err: any) {
        if (err instanceof ReservationConflictError || err?.statusCode === 409) {
          threwConflict = true;
          console.log(`    Correctly caught expected conflict: "${err.message}"`);
        } else {
          throw err;
        }
      }
      assert(threwConflict, 'approveMock threw ReservationConflictError for rejected question');

      // -------------------------------------------------------------
      // Test 5: Reject Mock with Feedback & Audit Logging
      // -------------------------------------------------------------
      console.log('\n[Test 5] Testing MockService.rejectMock()...');
      let threwEmptyReason = false;
      try {
        await MockService.rejectMock(testMock.id, testAdmin.id, {
          reason: '   ',
        });
      } catch (err: any) {
        threwEmptyReason = true;
        console.log(`    Correctly caught empty reason error: "${err.message}"`);
      }
      assert(threwEmptyReason, 'rejectMock rejected empty reason');

      const rejectResult = await MockService.rejectMock(testMock.id, testAdmin.id, {
        reason: 'Question 1 is invalid and option ordering is reversed.',
        category: 'Question Quality',
        priority: 'High',
        instruction: 'Replace Question 1 with an approved taxonomy item.',
        notes: 'Reviewed by automated test runner.',
      });

      assert(rejectResult.newStatus === 'rejected', 'Mock status transitioned to rejected');

      // Verify DB persistence of rejection fields
      const dbMockAfterRejection = await prisma.mocks.findUnique({
        where: { id: testMock.id },
      });
      assert(
        dbMockAfterRejection?.rejection_reason === 'Question 1 is invalid and option ordering is reversed.',
        'Rejection reason persisted in DB'
      );
      assert(dbMockAfterRejection?.rejection_priority === 'High', 'Rejection priority persisted in DB');
      assert(dbMockAfterRejection?.rejection_category === 'Question Quality', 'Rejection category persisted in DB');
      assert(
        dbMockAfterRejection?.rejection_instruction === 'Replace Question 1 with an approved taxonomy item.',
        'Rejection instruction persisted in DB'
      );

      // Verify audit entries in mock_workflows and mock_reviews
      const workflowEntry = await prisma.mock_workflows.findFirst({
        where: { mock_id: testMock.id, to_status: 'rejected' },
        orderBy: { created_at: 'desc' },
      });
      assert(Boolean(workflowEntry), 'Workflow transition recorded in mock_workflows');

      const reviewEntry = await prisma.mock_reviews.findFirst({
        where: { mock_id: testMock.id, action: 'rejected' },
        orderBy: { created_at: 'desc' },
      });
      assert(Boolean(reviewEntry), 'Review audit entry recorded in mock_reviews');

      // -------------------------------------------------------------
      // Test 6: Remove Rejected Question & Test Auto-Approval Invariant
      // -------------------------------------------------------------
      console.log('\n[Test 6] Testing Removal of Rejected Question & Successful Auto-Approval...');
      await prisma.mock_questions.deleteMany({
        where: { mock_id: testMock.id, question_id: rejectedQuestion.id },
      });

      await prisma.mocks.update({
        where: { id: testMock.id },
        data: { status: 'pending_review' },
      });

      const approvedResult = await MockService.approveMock(testMock.id, testAdmin.id);
      assert(
        ['approved', 'scheduled', 'live'].includes(approvedResult.newStatus),
        `Mock transitioned to valid approved status: ${approvedResult.newStatus}`
      );

      const dbMockAfterApproval = await prisma.mocks.findUnique({
        where: { id: testMock.id },
      });
      assert(Boolean(dbMockAfterApproval?.published_at), 'Mock published_at timestamp recorded');

      const refreshedPendingQ = await prisma.questions.findUnique({
        where: { id: pendingQuestion.id },
      });
      assert(refreshedPendingQ?.status === 'approved', 'Attached pending question auto-approved');

      // Cleanup
      await prisma.mock_questions.deleteMany({ where: { mock_id: testMock.id } });
      await prisma.mock_workflows.deleteMany({ where: { mock_id: testMock.id } });
      await prisma.mock_reviews.deleteMany({ where: { mock_id: testMock.id } });
      await prisma.mocks.delete({ where: { id: testMock.id } });
      await prisma.question_options.deleteMany({
        where: { question_id: { in: [rejectedQuestion.id, pendingQuestion.id] } },
      });
      await prisma.questions.deleteMany({
        where: { id: { in: [rejectedQuestion.id, pendingQuestion.id] } },
      });
      console.log('    Test entities cleaned up successfully.\n');
    }

    console.log('========================================================================');
    console.log(`  ALL ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY!`);
    console.log('========================================================================\n');
  } catch (error) {
    console.error('Test execution failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runVerification();
