import { PrismaClient } from '@prisma/client';
import { MockService } from '../services/mock.service';

const prisma = new PrismaClient();

async function runPhase3Phase4Tests() {
  console.log('================================================================');
  console.log('PHASE 3 & 4 COMPLETE VERIFICATION: MOCK & QUIZ SESSION BUILDERS');
  console.log('================================================================\n');

  try {
    // 1. Resolve real Admin and Expert users from public_users
    const allUsers = await prisma.public_users.findMany({
      take: 5,
      select: { id: true, email: true },
    });

    if (allUsers.length < 2) {
      throw new Error('At least two real users are needed in public_users to test isolation.');
    }

    const adminId = allUsers[0].id;
    const expertA_Id = allUsers[1].id;
    const expertB_Id = allUsers[2]?.id || allUsers[0].id;

    console.log(`Admin User: ${adminId} (${allUsers[0].email})`);
    console.log(`Expert A User: ${expertA_Id} (${allUsers[1].email})`);
    console.log(`Expert B User: ${expertB_Id} (${allUsers[2]?.email || allUsers[0].email})`);

    // Fetch existing question IDs from questions table to link
    const sampleQuestions = await prisma.questions.findMany({
      take: 12,
      select: { id: true },
    });

    if (sampleQuestions.length < 10) {
      console.warn('Fewer than 10 questions in DB; generating test mock question UUIDs.');
    }
    const qIds10 = sampleQuestions.slice(0, 10).map(q => q.id);
    while (qIds10.length < 10) {
      qIds10.push(`00000000-0000-0000-0000-${String(qIds10.length + 1).padStart(12, '0')}`);
    }
    const qIds3 = qIds10.slice(0, 3);
    const qIds4 = qIds10.slice(0, 4);

    // =========================================================================
    // TEST 1: Mock Question Validation (Must fail if < 10 questions)
    // =========================================================================
    console.log('\n--- TEST 1: Mock Question Validation (Rule: Min 10 questions) ---');
    let mockFailedAsExpected = false;
    try {
      await MockService.createMock({
        session_type: 'mock',
        title: 'Invalid Short Mock',
        question_ids: qIds3, // only 3 questions!
        created_by: adminId,
        owner_role: 'admin',
      });
    } catch (err: any) {
      mockFailedAsExpected = true;
      console.log(`✅ Correctly rejected Mock with only 3 questions: "${err.message}"`);
    }
    if (!mockFailedAsExpected) {
      throw new Error('FAILED: Mock creation should have failed with fewer than 10 questions.');
    }

    // =========================================================================
    // TEST 2: Quiz Question Validation (Must fail if < 3 questions)
    // =========================================================================
    console.log('\n--- TEST 2: Quiz Question Validation (Rule: Min 3 questions) ---');
    let quizFailedAsExpected = false;
    try {
      await MockService.createMock({
        session_type: 'quiz',
        title: 'Invalid Short Quiz',
        question_ids: qIds10.slice(0, 1), // only 1 question!
        created_by: adminId,
        owner_role: 'admin',
      });
    } catch (err: any) {
      quizFailedAsExpected = true;
      console.log(`✅ Correctly rejected Quiz with only 1 question: "${err.message}"`);
    }
    if (!quizFailedAsExpected) {
      throw new Error('FAILED: Quiz creation should have failed with fewer than 3 questions.');
    }

    // =========================================================================
    // TEST 3: Admin Mock Creation (session_type = 'mock')
    // =========================================================================
    console.log('\n--- TEST 3: Admin Mock Session Creation ---');
    const adminMock = await MockService.createMock({
      session_type: 'mock',
      title: 'UPSC Prelims Full Mock 2026',
      description: 'Comprehensive 10-question test session for UPSC Prelims',
      question_ids: qIds10,
      total_marks: 100,
      negative_marks: 0.33,
      est_duration_mins: 60,
      language: 'English',
      target_role: 'aspirant',
      visibility: 'public',
      created_by: adminId,
      owner_role: 'admin',
      schedule: {
        exam_date: '2026-11-20',
        start_time: '10:00',
        duration_mins: 60,
        grace_time_mins: 15,
      },
    });

    console.log(`Created Admin Mock ID: ${adminMock.id}`);
    console.log(`Code: ${adminMock.mock_code}, Session Type: ${adminMock.session_type}, Status: ${adminMock.status}`);
    if (adminMock.session_type !== 'mock') {
      throw new Error(`Expected session_type 'mock', got '${adminMock.session_type}'`);
    }
    if (!['approved', 'scheduled'].includes(adminMock.status)) {
      throw new Error(`Expected direct scheduling/approval for Admin Mock, got status '${adminMock.status}'`);
    }
    console.log('✅ Admin Mock created with direct scheduling workflow.');

    // =========================================================================
    // TEST 4: Admin Quiz Session Creation (session_type = 'quiz')
    // =========================================================================
    console.log('\n--- TEST 4: Admin Quiz Session Creation ---');
    const adminQuiz = await MockService.createMock({
      session_type: 'quiz',
      title: 'Daily Current Affairs Rapid Quiz',
      description: 'Quick 3-question evaluation quiz',
      question_ids: qIds3,
      total_marks: 3,
      negative_marks: 0,
      est_duration_mins: 10,
      language: 'Bengali',
      target_role: 'all',
      visibility: 'public',
      created_by: adminId,
      owner_role: 'admin',
      schedule: {
        exam_date: '2026-11-15',
        start_time: '14:00',
        duration_mins: 10,
      },
    });

    console.log(`Created Admin Quiz ID: ${adminQuiz.id}`);
    console.log(`Code: ${adminQuiz.mock_code}, Session Type: ${adminQuiz.session_type}, Status: ${adminQuiz.status}`);
    if (adminQuiz.session_type !== 'quiz') {
      throw new Error(`Expected session_type 'quiz', got '${adminQuiz.session_type}'`);
    }
    if (!['approved', 'scheduled'].includes(adminQuiz.status)) {
      throw new Error(`Expected direct scheduling for Admin Quiz, got status '${adminQuiz.status}'`);
    }
    console.log('✅ Admin Quiz created and persisted successfully.');

    // =========================================================================
    // TEST 5: Expert Quiz Creation (DIRECT ACTIVATION - NO ADMIN APPROVAL)
    // =========================================================================
    console.log('\n--- TEST 5: Expert Quiz Creation (Direct Activation Without Approval) ---');
    const expertQuiz = await MockService.createMock({
      session_type: 'quiz',
      title: "Expert A's Geometry Speed Quiz",
      description: 'Quick 4-question speed test authored by expert',
      question_ids: qIds4,
      total_marks: 4,
      negative_marks: 0.25,
      est_duration_mins: 15,
      language: 'English',
      target_role: 'student',
      visibility: 'public',
      created_by: expertA_Id,
      owner_role: 'expert',
      schedule: {
        exam_date: '2026-11-18',
        start_time: '16:00',
        duration_mins: 15,
      },
    });

    console.log(`Created Expert Quiz ID: ${expertQuiz.id}`);
    console.log(`Code: ${expertQuiz.mock_code}, Session Type: ${expertQuiz.session_type}, Status: ${expertQuiz.status}`);
    if (expertQuiz.session_type !== 'quiz') {
      throw new Error(`Expected session_type 'quiz', got '${expertQuiz.session_type}'`);
    }
    // Critical verification: Status MUST NOT be 'pending_review'
    if (expertQuiz.status === 'pending_review' || expertQuiz.status === 'ready_for_review') {
      throw new Error(`Violation: Expert Quiz was placed into pending review status! Got: '${expertQuiz.status}'`);
    }
    if (!['approved', 'scheduled'].includes(expertQuiz.status)) {
      throw new Error(`Expected direct scheduled/approved status for Expert Quiz, got '${expertQuiz.status}'`);
    }
    console.log('✅ Expert Quiz bypassed admin approval and directly scheduled/activated!');

    // =========================================================================
    // TEST 6: Expert Mock Creation & Approval Workflow (MANDATORY ADMIN REVIEW)
    // =========================================================================
    console.log('\n--- TEST 6: Expert Mock Creation & Approval Workflow ---');
    const expertMock = await MockService.createMock({
      session_type: 'mock',
      title: "Expert A's Physics National Mock",
      description: 'Full-length 10-question mock requiring admin review',
      question_ids: qIds10,
      total_marks: 100,
      negative_marks: 0.25,
      est_duration_mins: 60,
      language: 'Bengali',
      target_role: 'student',
      visibility: 'public',
      created_by: expertA_Id,
      owner_role: 'expert',
      schedule: {
        exam_date: '2026-11-25',
        start_time: '09:00',
        duration_mins: 60,
      },
    });

    console.log(`Created Expert Mock ID: ${expertMock.id}`);
    console.log(`Code: ${expertMock.mock_code}, Status: ${expertMock.status}`);
    // Critical verification: Expert Mock MUST have status = 'pending_review'
    if (expertMock.status !== 'pending_review') {
      throw new Error(`Violation: Expert Mock was not placed in 'pending_review'. Got '${expertMock.status}'`);
    }
    console.log('✅ Expert Mock correctly entered pending_review status for Admin decision.');

    // Admin approves the Expert Mock
    console.log('Admin reviewing and approving Expert Mock...');
    const approveResult = await MockService.approveMock(expertMock.id, adminId);
    console.log('Approval Result:', approveResult);
    if (!['approved', 'scheduled'].includes(approveResult.newStatus)) {
      throw new Error(`Expected status 'approved' or 'scheduled' after approval, got '${approveResult.newStatus}'`);
    }
    console.log('✅ Expert Mock successfully approved and transitioned to scheduled/live.');

    // Verify Quiz cannot be passed to approveMock
    let quizApprovalBlocked = false;
    try {
      await MockService.approveMock(expertQuiz.id, adminId);
    } catch (err: any) {
      quizApprovalBlocked = true;
      console.log(`✅ Correctly prevented Quiz from entering Mock approval endpoint: "${err.message}"`);
    }
    if (!quizApprovalBlocked) {
      throw new Error('FAILED: Quiz should not be processable by approveMock.');
    }

    // =========================================================================
    // TEST 7: Quiz Ownership & Access Isolation
    // =========================================================================
    console.log('\n--- TEST 7: Quiz Ownership & Access Isolation ---');
    // Expert B attempts to update Expert A's Quiz
    let isolationBlockedUpdate = false;
    try {
      await MockService.updateMock(expertQuiz.id, {
        title: "Malicious Tampered Title by Expert B",
        updated_by: expertB_Id,
        user_role: 'expert',
      });
    } catch (err: any) {
      isolationBlockedUpdate = true;
      console.log(`✅ Expert B blocked from modifying Expert A's Quiz: "${err.message}"`);
    }
    if (!isolationBlockedUpdate) {
      throw new Error("FAILED: Expert B was able to modify Expert A's private Quiz!");
    }

    // Expert B attempts to delete Expert A's Quiz
    let isolationBlockedDelete = false;
    try {
      await MockService.deleteMock(expertQuiz.id, expertB_Id, 'expert');
    } catch (err: any) {
      isolationBlockedDelete = true;
      console.log(`✅ Expert B blocked from deleting Expert A's Quiz: "${err.message}"`);
    }
    if (!isolationBlockedDelete) {
      throw new Error("FAILED: Expert B was able to delete Expert A's private Quiz!");
    }

    // Admin CAN update and manage
    const adminUpdate = await MockService.updateMock(expertQuiz.id, {
      title: "Expert A's Geometry Speed Quiz (Admin Verified)",
      updated_by: adminId,
      user_role: 'admin',
    });
    console.log(`✅ Admin successfully authorized to manage session: "${adminUpdate?.title}"`);

    // =========================================================================
    // TEST 8: Live Database Query Verifying Both 'mock' and 'quiz' Records
    // =========================================================================
    console.log('\n--- TEST 8: Database Query Proving Both "mock" and "quiz" Records ---');
    const typeCounts = await prisma.mocks.groupBy({
      by: ['session_type'],
      _count: { id: true },
    });
    console.log('Session Type Counts in PostgreSQL:');
    console.table(typeCounts);

    const mockCount = typeCounts.find(t => t.session_type === 'mock')?._count.id || 0;
    const quizCount = typeCounts.find(t => t.session_type === 'quiz')?._count.id || 0;

    console.log(`Total Mock Records: ${mockCount}`);
    console.log(`Total Quiz Records: ${quizCount}`);

    if (quizCount === 0) {
      throw new Error('FAILED: No Quiz records found in PostgreSQL database!');
    }
    if (mockCount === 0) {
      throw new Error('FAILED: No Mock records found in PostgreSQL database!');
    }

    // Fetch sample records of both types
    const sampleMock = await prisma.mocks.findFirst({
      where: { session_type: 'mock' },
      select: { id: true, title: true, mock_code: true, session_type: true, status: true, owner_role: true },
    });
    const sampleQuiz = await prisma.mocks.findFirst({
      where: { session_type: 'quiz' },
      select: { id: true, title: true, mock_code: true, session_type: true, status: true, owner_role: true },
    });

    console.log('\nSample Mock Record:', sampleMock);
    console.log('Sample Quiz Record:', sampleQuiz);

    console.log('\n================================================================');
    console.log('ALL PHASE 3 & 4 INTEGRATION TESTS PASSED WITH 100% SUCCESS!');
    console.log('================================================================');
  } catch (err) {
    console.error('❌ Test execution error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runPhase3Phase4Tests();
