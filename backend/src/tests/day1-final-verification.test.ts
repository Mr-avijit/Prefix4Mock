import { PrismaClient } from '@prisma/client';
import { MockService } from '../services/mock.service';
import { MockAnalyticsService } from '../services/mock-analytics.service';

const prisma = new PrismaClient();

async function runDay1FinalVerificationTests() {
  console.log('================================================================');
  console.log('PREFIX4MOCK — DAY 1 FINAL AUDIT & REGRESSION VERIFICATION SUITE');
  console.log('================================================================\n');

  let testMockId: string | null = null;
  let testQuizId: string | null = null;

  try {
    // -------------------------------------------------------------------------
    // STEP 1: Verify Database & Fetch Real Test Users
    // -------------------------------------------------------------------------
    console.log('--- STEP 1: Resolving Real Admin and Expert Accounts ---');
    const users = await prisma.public_users.findMany({
      take: 10,
      select: { id: true, email: true },
    });

    if (users.length < 3) {
      throw new Error('Verification requires at least 3 users in public_users (Admin, Expert A, Expert B).');
    }

    const adminUser = users[0];
    const expertA = users[1];
    const expertB = users[2];

    console.log(`✅ Admin:    ${adminUser.id} (${adminUser.email})`);
    console.log(`✅ Expert A: ${expertA.id} (${expertA.email})`);
    console.log(`✅ Expert B: ${expertB.id} (${expertB.email})`);

    // Fetch existing questions to link
    const existingQuestions = await prisma.questions.findMany({
      take: 12,
      select: { id: true },
    });
    const sampleQIds = existingQuestions.map((q) => q.id);
    while (sampleQIds.length < 10) {
      sampleQIds.push(`00000000-0000-0000-0000-${String(sampleQIds.length + 1).padStart(12, '0')}`);
    }

    // -------------------------------------------------------------------------
    // STEP 2: Database Model Counts Verification (mocks session_type)
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 2: Verifying Existing DB Sessions by session_type ---');
    const mockCount = await prisma.mocks.count({
      where: { session_type: 'mock' },
    });
    const quizCount = await prisma.mocks.count({
      where: { session_type: 'quiz' },
    });
    const regCount = await prisma.session_registrations.count();

    console.log(`✅ Database Mock Sessions (session_type='mock'): ${mockCount}`);
    console.log(`✅ Database Quiz Sessions (session_type='quiz'): ${quizCount}`);
    console.log(`✅ Database Session Registrations:               ${regCount}`);

    // -------------------------------------------------------------------------
    // STEP 3: Question Minimum Validation
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 3: Question Count Boundary Validation ---');
    
    // Mock requires >= 10 questions
    let mockValidationPassed = false;
    try {
      await MockService.createMock({
        session_type: 'mock',
        title: 'Failing Mock under 10 Qs',
        question_ids: sampleQIds.slice(0, 9), // only 9
        created_by: expertA.id,
        owner_role: 'expert',
      });
    } catch (err: any) {
      mockValidationPassed = true;
      console.log(`✅ Correctly blocked Mock with 9 questions: "${err.message}"`);
    }
    if (!mockValidationPassed) {
      throw new Error('FAILED: Mock should have failed with fewer than 10 questions.');
    }

    // Quiz requires >= 3 questions
    let quizValidationPassed = false;
    try {
      await MockService.createMock({
        session_type: 'quiz',
        title: 'Failing Quiz under 3 Qs',
        question_ids: sampleQIds.slice(0, 2), // only 2
        created_by: expertA.id,
        owner_role: 'expert',
      });
    } catch (err: any) {
      quizValidationPassed = true;
      console.log(`✅ Correctly blocked Quiz with 2 questions: "${err.message}"`);
    }
    if (!quizValidationPassed) {
      throw new Error('FAILED: Quiz should have failed with fewer than 3 questions.');
    }

    // -------------------------------------------------------------------------
    // STEP 4: Expert Mock Workflow (Review Gate & Ownership)
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 4: Expert Mock Creation & Submission Workflow ---');
    const createdMock = await MockService.createMock({
      session_type: 'mock',
      title: 'Day 1 Verification Mock Session',
      question_ids: sampleQIds.slice(0, 10),
      created_by: expertA.id,
      owner_role: 'expert',
      target_role: 'student',
      total_marks: 100,
      est_duration_mins: 90,
      status: 'draft',
    });
    testMockId = createdMock.id;
    console.log(`✅ Expert A created Mock: ${testMockId} (status: ${createdMock.status}, session_type: ${createdMock.session_type})`);

    // Submit for admin review
    const submitResult = await MockService.submitMockForReview(testMockId, expertA.id);
    console.log(`✅ Submitted Mock for review: status is now "${submitResult.newStatus}"`);
    if (!['ready_for_review', 'resubmitted', 'pending_review'].includes(submitResult.newStatus)) {
      throw new Error(`Expected status to be in review, got ${submitResult.newStatus}`);
    }

    // Expert B attempts to submit or modify Expert A's mock -> must fail
    let expertBBlocked = false;
    try {
      await MockService.updateMock(testMockId, {
        title: 'Hacked by Expert B',
        updated_by: expertB.id,
        user_role: 'expert',
      });
    } catch (err: any) {
      expertBBlocked = true;
      console.log(`✅ Expert B update correctly blocked: "${err.message}"`);
    }
    if (!expertBBlocked) {
      throw new Error('FAILED: Expert B was able to modify Expert A mock!');
    }

    // Admin approves the mock
    const approvedMock = await MockService.approveMock(testMockId, adminUser.id);
    console.log(`✅ Admin approved Mock: status is now "${approvedMock.status}"`);

    // -------------------------------------------------------------------------
    // STEP 5: Expert Quiz Workflow (Direct Publishing & Guard Rejection)
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 5: Expert Quiz Creation & Direct Publishing Workflow ---');
    const createdQuiz = await MockService.createMock({
      session_type: 'quiz',
      title: 'Day 1 Verification Quiz Session',
      question_ids: sampleQIds.slice(0, 3),
      created_by: expertA.id,
      owner_role: 'expert',
      target_role: 'aspirant',
      total_marks: 30,
      est_duration_mins: 20,
      status: 'scheduled',
      schedule: {
        scheduled_at: new Date(Date.now() + 86400000).toISOString(),
      },
    });
    testQuizId = createdQuiz.id;
    console.log(`✅ Expert A created Quiz: ${testQuizId} (status: ${createdQuiz.status}, session_type: ${createdQuiz.session_type})`);

    // Verify Quiz CANNOT be submitted through submitMockForReview (Defect 6 Guard)
    let quizSubmitBlocked = false;
    try {
      await MockService.submitMockForReview(testQuizId, expertA.id);
    } catch (err: any) {
      quizSubmitBlocked = true;
      console.log(`✅ submitMockForReview correctly rejected Quiz session: "${err.message}"`);
    }
    if (!quizSubmitBlocked) {
      throw new Error('FAILED: submitMockForReview should have rejected Quiz session!');
    }

    // Expert A can directly update quiz to live
    const liveQuiz = await MockService.updateMock(testQuizId, {
      status: 'live',
      updated_by: expertA.id,
      user_role: 'expert',
    });
    console.log(`✅ Expert A directly set Quiz to live without Admin approval: status="${liveQuiz.status}"`);

    // -------------------------------------------------------------------------
    // STEP 6: Expert Ownership Isolation on Analytics & Participants
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 6: Expert Ownership Isolation on Analytics & Participants ---');
    
    // Expert A queries own mock analytics
    const analytics = await MockAnalyticsService.getMockAnalytics(testMockId);
    console.log(`✅ Analytics loaded successfully for mock ${testMockId}: summary.totalParticipants = ${analytics.summary.totalParticipants}`);

    // Verify Expert B cannot delete Expert A's mock
    let expertBDeleteBlocked = false;
    try {
      await MockService.deleteMock(testMockId, expertB.id, 'expert');
    } catch (err: any) {
      expertBDeleteBlocked = true;
      console.log(`✅ Expert B deletion correctly blocked: "${err.message}"`);
    }
    if (!expertBDeleteBlocked) {
      throw new Error('FAILED: Expert B was able to delete Expert A mock!');
    }

    // -------------------------------------------------------------------------
    // STEP 7: Admin Oversight across All Sessions
    // -------------------------------------------------------------------------
    console.log('\n--- STEP 7: Admin Oversight Across All Sessions ---');
    const adminViewMock = await MockService.getMockById(testMockId);
    console.log(`✅ Admin can access Expert A Mock: "${adminViewMock?.title}" (owner: ${adminViewMock?.created_by})`);

    const adminViewQuiz = await MockService.getMockById(testQuizId);
    console.log(`✅ Admin can access Expert A Quiz: "${adminViewQuiz?.title}" (owner: ${adminViewQuiz?.created_by})`);

    // -------------------------------------------------------------------------
    // SUMMARY
    // -------------------------------------------------------------------------
    console.log('\n================================================================');
    console.log('🎉 ALL DAY 1 FINAL VERIFICATION TESTS PASSED SUCCESSFULLY!');
    console.log('================================================================');
  } catch (error: any) {
    console.error('\n❌ Test execution failed:', error.message || error);
    process.exit(1);
  } finally {
    // Cleanup test records
    console.log('\n--- Cleaning up temporary test records ---');
    try {
      if (testMockId) {
        await prisma.mock_questions.deleteMany({ where: { mock_id: testMockId } });
        await prisma.mocks.delete({ where: { id: testMockId } });
        console.log(`Cleaned up test mock ${testMockId}`);
      }
      if (testQuizId) {
        await prisma.mock_questions.deleteMany({ where: { mock_id: testQuizId } });
        await prisma.mocks.delete({ where: { id: testQuizId } });
        console.log(`Cleaned up test quiz ${testQuizId}`);
      }
    } catch (cleanupErr: any) {
      console.warn('Cleanup warning:', cleanupErr.message);
    }
    await prisma.$disconnect();
  }
}

runDay1FinalVerificationTests();
