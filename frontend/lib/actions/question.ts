"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { Question, QuestionOption, QuestionFilter, QuestionType, QuestionStatus } from "@/types/question";

/**
 * Helper to check role of currently logged in user
 */
async function getCurrentUserRole(): Promise<{ userId: string | null; role: string | null }> {
  try {
    const client = await createClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return { userId: null, role: null };

    const adminClient = createAdminClient();
    const { data: roleData } = await adminClient
      .from("user_roles")
      .select("roles(code)")
      .eq("user_id", user.id)
      .maybeSingle();

    const joinedRole = Array.isArray(roleData?.roles) ? roleData.roles[0] : roleData?.roles;
    const userRole = joinedRole && typeof joinedRole === "object" && "code" in joinedRole 
      ? (joinedRole as { code: string }).code 
      : null;

    return { userId: user.id, role: userRole };
  } catch {
    return { userId: null, role: null };
  }
}

/**
 * Seed a set of high-quality sample questions if database is empty.
 * Uses real UUID lookups from WBBSE/CBSE, Class 10/11, JEE/NEET, Physics/Maths/Chem.
 */
async function seedSampleQuestions(userId: string): Promise<boolean> {
  const client = createAdminClient();
  
  try {
    console.log("Seeding sample questions for user:", userId);
    
    // Sample Question 1: Physics (CBSE / Class 10) - Single Choice
    const q1 = {
      id: "90000000-0000-0000-0000-000000000001",
      question_code: "EN-STU-10-PHY-29481",
      created_by: userId,
      question_type: "single_choice" as QuestionType,
      statement: "What is the work done in moving a charge of 5 C across two points having a potential difference of 12 V?",
      explanation: "Work done (W) = Charge (Q) × Potential Difference (V) = 5 C × 12 V = 60 Joules.",
      language_id: "44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44", // English
      difficulty_id: "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11", // Easy
      marks: 1.00,
      negative_marks: 0.25,
      status: "approved" as QuestionStatus,
      is_active: true
    };

    // Sample Question 2: Math (JEE Main) - Single Choice
    const q2 = {
      id: "90000000-0000-0000-0000-000000000002",
      question_code: "EN-ASP-JEE-MAT-83921",
      created_by: userId,
      question_type: "single_choice" as QuestionType,
      statement: "Find the roots of the quadratic equation x^2 - 5x + 6 = 0.",
      explanation: "Factorizing the equation: (x - 2)(x - 3) = 0. Thus, x = 2 and x = 3 are the roots.",
      language_id: "44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44", // English
      difficulty_id: "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11", // Easy
      marks: 4.00,
      negative_marks: 1.00,
      status: "approved" as QuestionStatus,
      is_active: true
    };

    // Sample Question 3: Bengali Chemistry (WBBSE / Class 10)
    const q3 = {
      id: "90000000-0000-0000-0000-000000000003",
      question_code: "BN-STU-10-CHM-74839",
      created_by: userId,
      question_type: "single_choice" as QuestionType,
      statement: "কোনটি পদার্থের ভৌত অবস্থা নয়?",
      explanation: "কঠিন, তরল ও গ্যাসীয় পদার্থের প্রধান তিনটি ভৌত অবস্থা। কিন্তু কলয়েড কোনো ভৌত অবস্থা নয়, এটি একটি অসমসত্ত্ব মিশ্রণ অবস্থা।",
      language_id: "55e3e832-9e0f-8a6b-3e2f-5e6f7a8b9c55", // Bengali
      difficulty_id: "11a3e821-5a6b-4c2d-9a8b-1b2c3d4e5f11", // Easy
      marks: 1.00,
      negative_marks: 0.33,
      status: "approved" as QuestionStatus,
      is_active: true
    };

    // Sample Question 4: Math Calculus (JEE Main) - Medium
    const q4 = {
      id: "90000000-0000-0000-0000-000000000004",
      question_code: "EN-ASP-JEE-MAT-10294",
      created_by: userId,
      question_type: "single_choice" as QuestionType,
      statement: "Let f(x) = x^3 - 3x^2 + 2x. Find the critical points of f(x).",
      explanation: "f'(x) = 3x^2 - 6x + 2. Setting f'(x) = 0 gives x = (6 ± \u221a(36 - 24)) / 6 = 1 ± 1/\u221a3.",
      language_id: "44d3e831-8d9e-7f5a-2d1e-4e5f6a7b8c44", // English
      difficulty_id: "22b3e822-6b7c-5d3e-0b9c-2c3d4e5f6a22", // Medium
      marks: 4.00,
      negative_marks: 1.00,
      status: "pending_review" as QuestionStatus,
      is_active: true
    };

    // Insert questions
    await client.from("questions").insert([q1, q2, q3, q4]);

    // Insert options
    const options = [
      // Q1 options
      { question_id: q1.id, option_key: "A", option_text: "60 J", is_correct: true, sort_order: 1 },
      { question_id: q1.id, option_key: "B", option_text: "2.4 J", is_correct: false, sort_order: 2 },
      { question_id: q1.id, option_key: "C", option_text: "17 J", is_correct: false, sort_order: 3 },
      { question_id: q1.id, option_key: "D", option_text: "0.41 J", is_correct: false, sort_order: 4 },
      // Q2 options
      { question_id: q2.id, option_key: "A", option_text: "x = 2, 3", is_correct: true, sort_order: 1 },
      { question_id: q2.id, option_key: "B", option_text: "x = -2, -3", is_correct: false, sort_order: 2 },
      { question_id: q2.id, option_key: "C", option_text: "x = 1, 5", is_correct: false, sort_order: 3 },
      { question_id: q2.id, option_key: "D", option_text: "x = 0, 6", is_correct: false, sort_order: 4 },
      // Q3 options
      { question_id: q3.id, option_key: "A", option_text: "কঠিন (Solid)", is_correct: false, sort_order: 1 },
      { question_id: q3.id, option_key: "B", option_text: "তরল (Liquid)", is_correct: false, sort_order: 2 },
      { question_id: q3.id, option_key: "C", option_text: "গ্যাসীয় (Gas)", is_correct: false, sort_order: 3 },
      { question_id: q3.id, option_key: "D", option_text: "কলয়েড (Colloid)", is_correct: true, sort_order: 4 },
      // Q4 options
      { question_id: q4.id, option_key: "A", option_text: "x = 1 \u00b1 1/\u221a3", is_correct: true, sort_order: 1 },
      { question_id: q4.id, option_key: "B", option_text: "x = 1, 2", is_correct: false, sort_order: 2 },
      { question_id: q4.id, option_key: "C", option_text: "x = 0, \u00b11", is_correct: false, sort_order: 3 },
      { question_id: q4.id, option_key: "D", option_text: "No real solutions", is_correct: false, sort_order: 4 }
    ];
    await client.from("question_options").insert(options);

    // Insert taxonomy links
    const subjectsMap = [
      { question_id: q1.id, subject_id: "50b1ec10-0000-0000-0000-000000000001" }, // Physics
      { question_id: q2.id, subject_id: "50b1ec30-0000-0000-0000-000000000003" }, // Maths
      { question_id: q3.id, subject_id: "50b1ec20-0000-0000-0000-000000000002" }, // Chem
      { question_id: q4.id, subject_id: "50b1ec30-0000-0000-0000-000000000003" }  // Maths
    ];
    await client.from("question_subjects").insert(subjectsMap);

    const topicsMap = [
      { question_id: q1.id, topic_id: "7091c000-0000-0000-0000-000000000102" }, // Electromagnetism
      { question_id: q2.id, topic_id: "7091c000-0000-0000-0000-000000001301" }, // Quadratic Equations
      { question_id: q3.id, topic_id: "7091c000-0000-0000-0000-000000000101" }, // Mechanics (Chem State)
      { question_id: q4.id, topic_id: "7091c000-0000-0000-0000-000000000302" }  // Calculus
    ];
    await client.from("question_topics").insert(topicsMap);

    const examsMap = [
      { question_id: q2.id, exam_id: "e1ab0000-0000-0000-0000-000000000001" }, // JEE Main
      { question_id: q4.id, exam_id: "e1ab0000-0000-0000-0000-000000000001" }  // JEE Main
    ];
    await client.from("question_exams").insert(examsMap);

    return true;
  } catch (err) {
    console.error("Error seeding sample questions:", err);
    return false;
  }
}

/**
 * Fetch Questions List with Filters & Pagination
 */
export async function getQuestionsList(params: {
  page: number;
  limit: number;
  filters?: QuestionFilter;
}) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || !role) {
      return { success: false, error: "Unauthorized. Please log in." };
    }

    const client = createAdminClient();
    
    // Check if table is empty. If yes, seed sample questions automatically.
    const { count: questionsCount } = await client
      .from("questions")
      .select("id", { count: "exact", head: true });

    if (questionsCount === 0) {
      await seedSampleQuestions(userId);
    }

    // Build query
    let query = client
      .from("questions")
      .select(`
        *,
        options:question_options(*),
        languages(name, code),
        difficulties(name, code),
        created_by_user:users(
          email,
          profile:user_profiles(display_name, avatar_url)
        ),
        question_subjects(subject:subjects(id, name, code)),
        question_topics(topic:topics(id, name, parent_id)),
        question_exams(exam:exams(id, name, code))
      `, { count: "exact" });

    // Apply role boundaries:
    // Experts can only see approved questions + their own drafts/pending items.
    // Admins can see everything.
    if (role === "expert") {
      query = query.or(`status.eq.approved,created_by.eq.${userId}`);
    }

    // Apply Search
    if (params.filters?.search && params.filters.search.trim() !== "") {
      const term = `%${params.filters.search.trim()}%`;
      query = query.or(`statement.ilike.${term},question_code.ilike.${term}`);
    }

    // Apply Availability / Status Filters
    if (params.filters?.availability && params.filters.availability !== "all") {
      const avail = params.filters.availability;
      if (avail === "available" || avail === "approved") {
        query = query.eq("status", "approved");
      } else if (avail === "in_review" || avail === "pending" || avail === "pending_review") {
        query = query.eq("status", "pending_review");
      } else if (avail === "rejected") {
        query = query.eq("status", "rejected");
      } else if (avail === "my_questions" && userId) {
        query = query.eq("created_by", userId);
      } else if (avail === "archived") {
        query = query.eq("status", "archived");
      } else if (avail === "draft") {
        query = query.eq("status", "draft");
      }
    }

    // Apply Category/Exams/Subject Filters
    if (params.filters?.difficulty_id) {
      query = query.eq("difficulty_id", params.filters.difficulty_id);
    }
    if (params.filters?.language_id) {
      query = query.eq("language_id", params.filters.language_id);
    }

    // Apply Taxonomy Filters (via Subqueries)
    if (params.filters?.subject_id) {
      // Fetch matching question IDs first
      const { data: qSubs } = await client
        .from("question_subjects")
        .select("question_id")
        .eq("subject_id", params.filters.subject_id);
      
      const qIds = qSubs?.map(s => s.question_id) || [];
      if (qIds.length === 0) return { success: true, questions: [], totalCount: 0 };
      query = query.in("id", qIds);
    }

    if (params.filters?.exam_id) {
      const { data: qExams } = await client
        .from("question_exams")
        .select("question_id")
        .eq("exam_id", params.filters.exam_id);

      const qIds = qExams?.map(e => e.question_id) || [];
      if (qIds.length === 0) return { success: true, questions: [], totalCount: 0 };
      query = query.in("id", qIds);
    }

    // Sort and Paginate
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data: rawQuestions, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      return { success: false, error: error.message };
    }

    // Transform and map to compatible UI fields
    const questions: Question[] = (rawQuestions || []).map(q => {
      // Find subject name
      const subObj = q.question_subjects?.[0]?.subject;
      const topicObj = q.question_topics?.[0]?.topic;
      const examObj = q.question_exams?.[0]?.exam;

      // Map option fields
      const mappedOptions = (q.options || []).map((o: any) => ({
        id: o.id,
        question_id: o.question_id,
        option_key: o.option_key,
        option_text: o.option_text,
        is_correct: o.is_correct,
        sort_order: o.sort_order,
        option_image_url: o.option_image_url
      })).sort((a: any, b: any) => a.sort_order - b.sort_order);

      const mappedQuestion: Question = {
        id: q.id,
        question_code: q.question_code,
        created_by: q.created_by,
        question_type: q.question_type,
        statement: q.statement,
        statement_html: q.statement_html,
        explanation: q.explanation,
        language_id: q.language_id,
        difficulty_id: q.difficulty_id,
        marks: Number(q.marks),
        negative_marks: Number(q.negative_marks),
        status: q.status,
        created_at: q.created_at,
        updated_at: q.updated_at,
        
        options: mappedOptions,
        
        author_name: q.created_by_user?.profile?.display_name || q.created_by_user?.email || "System",
        author_avatar: q.created_by_user?.profile?.avatar_url,
        author_role: role === "expert" && q.created_by === userId ? "You" : "Expert",
        
        language_name: q.languages?.name || "English",
        difficulty_name: q.difficulties?.name || "Medium",

        subject_id: subObj?.id,
        subject_name: subObj?.name || "",
        topic_id: topicObj?.id,
        topic_name: topicObj?.name || "",
        exam_id: examObj?.id,
        exam_name: examObj?.name || "",

        // Legacy compatibility
        unique_id: q.question_code,
        question_text: q.statement || "",
        subject: subObj?.name || "",
        category: examObj?.name || "Class 10",
        difficulty: q.difficulties?.name || "Medium",
        availability_status: q.status === "approved" ? "available" : q.status === "pending_review" ? "in_review" : q.status === "draft" ? "draft" : "archived",

        times_used: q.times_used || 0,
        times_correct: q.times_correct || 0,
        times_wrong: q.times_wrong || 0
      };

      return mappedQuestion;
    });

    return {
      success: true,
      questions,
      totalCount: count || 0
    };

  } catch (err: any) {
    console.error("[getQuestionsList] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch lookup filter options for the Question Bank dropdown selectors
 */
export async function getQuestionMetadata() {
  try {
    const client = createAdminClient();

    const { data: boards } = await client.from("boards").select("*").eq("status", "active");
    const { data: classes } = await client.from("classes").select("*").eq("status", "active").order("sort_order");
    const { data: exams } = await client.from("exams").select("*").eq("status", "active");
    const { data: examCategories } = await client.from("exam_categories").select("*").eq("status", "active");
    const { data: subjects } = await client.from("subjects").select("*").eq("status", "active");
    const { data: topics } = await client.from("topics").select("*").eq("status", "active");
    const { data: languages } = await client.from("languages").select("*").eq("status", "active");
    const { data: difficulties } = await client.from("difficulties").select("*");

    return {
      success: true,
      boards: boards || [],
      classes: classes || [],
      exams: exams || [],
      examCategories: examCategories || [],
      subjects: subjects || [],
      topics: topics || [],
      languages: languages || [],
      difficulties: difficulties || []
    };
  } catch (err: any) {
    console.error("[getQuestionMetadata] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Create a new Question and Options in database
 */
export async function createQuestion(formData: {
  question_type: QuestionType;
  statement: string;
  explanation: string;
  language_id: string;
  difficulty_id: string;
  marks: number;
  negative_marks: number;
  options: Array<{ option_key: string; option_text: string | null; is_correct: boolean; sort_order: number; option_image_url?: string | null }>;
  subject_id?: string;
  topic_id?: string;
  exam_id?: string;
}) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || !role) {
      return { success: false, error: "Unauthorized. Please log in." };
    }

    const client = createAdminClient();

    // 1. Generate Question Code (e.g. EN-STU-10-PHY-18239)
    const { data: lang } = await client.from("languages").select("code").eq("id", formData.language_id).single();
    const { data: diff } = await client.from("difficulties").select("code").eq("id", formData.difficulty_id).single();
    
    const langCode = lang?.code?.toUpperCase() || "EN";
    const roleCode = "ASP"; // default
    const catCode = formData.exam_id ? "JEE" : "10";
    
    let subCode = "GEN";
    if (formData.subject_id) {
      const { data: sub } = await client.from("subjects").select("code").eq("id", formData.subject_id).single();
      subCode = sub?.code?.toUpperCase() || "GEN";
    }
    const rand5 = Math.floor(10000 + Math.random() * 90000);
    const questionCode = `${langCode}-${roleCode}-${catCode}-${subCode}-${rand5}`;

    // 2. Determine Initial Status
    const status: QuestionStatus = role === "admin" ? "approved" : "pending_review";

    // 3. Insert into questions table
    const { data: qData, error: qErr } = await client
      .from("questions")
      .insert({
        question_code: questionCode,
        created_by: userId,
        question_type: formData.question_type,
        statement: formData.statement,
        explanation: formData.explanation,
        language_id: formData.language_id,
        difficulty_id: formData.difficulty_id,
        marks: formData.marks,
        negative_marks: formData.negative_marks,
        status: status,
        is_active: true
      })
      .select()
      .single();

    if (qErr || !qData) {
      return { success: false, error: qErr?.message || "Failed to create question." };
    }

    const questionId = qData.id;

    // 4. Insert question options
    const mappedOptions = formData.options.map(opt => ({
      question_id: questionId,
      option_key: opt.option_key,
      option_text: opt.option_text,
      is_correct: opt.is_correct,
      sort_order: opt.sort_order,
      option_image_url: opt.option_image_url || null
    }));

    const { error: optErr } = await client.from("question_options").insert(mappedOptions);
    if (optErr) {
      // rollback question
      await client.from("questions").delete().eq("id", questionId);
      return { success: false, error: optErr.message };
    }

    // 5. Map Taxonomy
    if (formData.subject_id) {
      await client.from("question_subjects").insert({ question_id: questionId, subject_id: formData.subject_id });
    }
    if (formData.topic_id) {
      await client.from("question_topics").insert({ question_id: questionId, topic_id: formData.topic_id });
    }
    if (formData.exam_id) {
      await client.from("question_exams").insert({ question_id: questionId, exam_id: formData.exam_id });
    }

    // Create audit review record
    await client.from("question_reviews").insert({
      question_id: questionId,
      reviewer_id: userId,
      action: "submitted",
      comment: "Initial question publication."
    });

    return { success: true, questionId };
  } catch (err: any) {
    console.error("[createQuestion] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Update an existing Question and options
 */
export async function updateQuestion(questionId: string, formData: {
  question_type: QuestionType;
  statement: string;
  explanation: string;
  language_id: string;
  difficulty_id: string;
  marks: number;
  negative_marks: number;
  options: Array<{ option_key: string; option_text: string | null; is_correct: boolean; sort_order: number; option_image_url?: string | null }>;
  subject_id?: string;
  topic_id?: string;
  exam_id?: string;
}) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || !role) {
      return { success: false, error: "Unauthorized. Please log in." };
    }

    const client = createAdminClient();

    // Check ownership
    const { data: existingQ } = await client.from("questions").select("created_by, status").eq("id", questionId).single();
    if (!existingQ) {
      return { success: false, error: "Question not found." };
    }

    if (role !== "admin" && existingQ.created_by !== userId) {
      return { success: false, error: "Unauthorized. You can only edit your own questions." };
    }

    // Experts editing an approved/rejected question reset status to pending_review
    const status: QuestionStatus = role === "admin" ? "approved" : "pending_review";

    // 1. Update questions table
    const { error: qErr } = await client
      .from("questions")
      .update({
        question_type: formData.question_type,
        statement: formData.statement,
        explanation: formData.explanation,
        language_id: formData.language_id,
        difficulty_id: formData.difficulty_id,
        marks: formData.marks,
        negative_marks: formData.negative_marks,
        status: status,
        updated_at: new Date().toISOString()
      })
      .eq("id", questionId);

    if (qErr) {
      return { success: false, error: qErr.message };
    }

    // 2. Update Options (Clear old, write new)
    await client.from("question_options").delete().eq("question_id", questionId);
    
    const mappedOptions = formData.options.map(opt => ({
      question_id: questionId,
      option_key: opt.option_key,
      option_text: opt.option_text,
      is_correct: opt.is_correct,
      sort_order: opt.sort_order,
      option_image_url: opt.option_image_url || null
    }));
    await client.from("question_options").insert(mappedOptions);

    // 3. Update Taxonomy
    await client.from("question_subjects").delete().eq("question_id", questionId);
    if (formData.subject_id) {
      await client.from("question_subjects").insert({ question_id: questionId, subject_id: formData.subject_id });
    }

    await client.from("question_topics").delete().eq("question_id", questionId);
    if (formData.topic_id) {
      await client.from("question_topics").insert({ question_id: questionId, topic_id: formData.topic_id });
    }

    await client.from("question_exams").delete().eq("question_id", questionId);
    if (formData.exam_id) {
      await client.from("question_exams").insert({ question_id: questionId, exam_id: formData.exam_id });
    }

    // Add Audit Log
    await client.from("question_reviews").insert({
      question_id: questionId,
      reviewer_id: userId,
      action: role === "admin" ? "approved" : "edited",
      comment: `Question updated by ${role}. Status is ${status}.`
    });

    return { success: true };
  } catch (err: any) {
    console.error("[updateQuestion] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Delete a Question
 */
export async function deleteQuestion(questionId: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }

    const client = createAdminClient();

    // Restrict if question is locked in a mock test
    const { count: isUsed } = await client
      .from("mock_questions")
      .select("id", { count: "exact", head: true })
      .eq("question_id", questionId);

    if (isUsed && isUsed > 0) {
      return { success: false, error: "Cannot delete question. It is currently locked in an active mock test queue." };
    }

    // Cascade deletes on database are set, but to be clean:
    await client.from("question_options").delete().eq("question_id", questionId);
    await client.from("question_subjects").delete().eq("question_id", questionId);
    await client.from("question_topics").delete().eq("question_id", questionId);
    await client.from("question_exams").delete().eq("question_id", questionId);
    await client.from("question_reviews").delete().eq("question_id", questionId);
    
    const { error } = await client.from("questions").delete().eq("id", questionId);
    if (error) return { success: false, error: error.message };

    return { success: true };
  } catch (err: any) {
    console.error("[deleteQuestion] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Update Question Status (Moderation: Approve / Reject / Suspend)
 */
export async function updateQuestionStatus(
  questionId: string,
  status: QuestionStatus,
  comment: string
) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }

    const client = createAdminClient();

    const { error: updateErr } = await client
      .from("questions")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", questionId);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    // Insert review comment
    const action = status === "approved" ? "approved" : status === "rejected" ? "rejected" : "revision_requested";
    await client.from("question_reviews").insert({
      question_id: questionId,
      reviewer_id: userId,
      action: action,
      comment: comment || `Status updated to ${status}`
    });

    // Send notifications to the expert who created the question
    const { data: questionOwner } = await client.from("questions").select("created_by, question_code").eq("id", questionId).single();
    if (questionOwner) {
      const message = status === "approved"
        ? `Congratulations! Your question ${questionOwner.question_code} has been approved.`
        : `Your question ${questionOwner.question_code} was rejected. Reason: ${comment}`;

      await client.from("notifications").insert({
        user_id: questionOwner.created_by,
        title: `Question Review: ${status.toUpperCase()}`,
        message: message,
        type: "system",
        status: "unread"
      });
    }

    return { success: true };
  } catch (err: any) {
    console.error("[updateQuestionStatus] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Bulk Question Status Moderation (Approve / Reject Selected Question IDs)
 */
export async function updateMultipleQuestionsStatus(
  questionIds: string[],
  status: QuestionStatus,
  comment: string
) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }

    if (!questionIds || !Array.isArray(questionIds) || questionIds.length === 0) {
      return { success: false, error: "No question IDs provided for bulk moderation." };
    }

    const client = createAdminClient();

    // Update ONLY selected question IDs
    const { error: updateErr } = await client
      .from("questions")
      .update({ status, updated_at: new Date().toISOString() })
      .in("id", questionIds);

    if (updateErr) {
      return { success: false, error: updateErr.message };
    }

    // Insert review audit entries for each question ID
    const action = status === "approved" ? "approved" : status === "rejected" ? "rejected" : "revision_requested";
    const reviewRows = questionIds.map(qId => ({
      question_id: qId,
      reviewer_id: userId,
      action: action,
      comment: comment || `Bulk status updated to ${status}`
    }));

    await client.from("question_reviews").insert(reviewRows);

    // Send notifications to question owners
    const { data: owners } = await client
      .from("questions")
      .select("id, created_by, question_code")
      .in("id", questionIds);

    if (owners && owners.length > 0) {
      const notifications = owners.map(o => ({
        user_id: o.created_by,
        title: `Question Review: ${status.toUpperCase()}`,
        message: status === "approved"
          ? `Your question ${o.question_code} has been approved by Admin.`
          : `Your question ${o.question_code} was rejected. Reason: ${comment || 'No comment provided.'}`,
        type: "system",
        status: "unread"
      }));

      await client.from("notifications").insert(notifications);
    }

    return { success: true, updatedCount: questionIds.length };
  } catch (err: any) {
    console.error("[updateMultipleQuestionsStatus] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Fetch stats counts of questions in the database
 */
export async function getQuestionStats() {
  try {
    const client = createAdminClient();
    
    // Total Questions
    const { count: total } = await client
      .from("questions")
      .select("id", { count: "exact", head: true });

    // Approved Questions
    const { count: approved } = await client
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "approved");

    // Pending Questions
    const { count: pending } = await client
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_review");

    // Suspended/Archived Questions
    const { count: suspended } = await client
      .from("questions")
      .select("id", { count: "exact", head: true })
      .eq("status", "archived");

    return {
      success: true,
      stats: {
        total: total || 0,
        approved: approved || 0,
        pending: pending || 0,
        suspended: suspended || 0
      }
    };
  } catch (err: any) {
    console.error("[getQuestionStats] error:", err);
    return { success: false, error: err.message };
  }
}

/**
 * Create a new Subject taxonomy row
 */
export async function createSubject(name: string, code: string, description: string = "") {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }

    const client = createAdminClient();
    const { data, error } = await client
      .from("subjects")
      .insert({
        name,
        code: code.toLowerCase(),
        description,
        status: "active"
      })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, subject: data };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Create a new Topic taxonomy row
 */
export async function createTopic(name: string, subjectId: string, description: string = "") {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }

    const client = createAdminClient();
    const { data, error } = await client
      .from("topics")
      .insert({
        name,
        subject_id: subjectId,
        description,
        status: "active"
      })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, topic: data };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Class CRUD Actions
 */
export async function createClass(name: string, code: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { data, error } = await client
      .from("classes")
      .insert({ name, code: code.toLowerCase(), status: "active" })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, class: data };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateClass(id: string, name: string, code: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { error } = await client
      .from("classes")
      .update({ name, code: code.toLowerCase(), updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function deleteClass(id: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { error } = await client
      .from("classes")
      .delete()
      .eq("id", id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Exam Category CRUD Actions
 */
export async function createExamCategory(name: string, code: string, examId: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { data, error } = await client
      .from("exam_categories")
      .insert({ name, code: code.toLowerCase(), exam_id: examId, status: "active" })
      .select()
      .single();

    if (error) return { success: false, error: error.message };
    return { success: true, examCategory: data };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateExamCategory(id: string, name: string, code: string, examId: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { error } = await client
      .from("exam_categories")
      .update({ name, code: code.toLowerCase(), exam_id: examId, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function deleteExamCategory(id: string) {
  try {
    const { userId, role } = await getCurrentUserRole();
    if (!userId || role !== "admin") {
      return { success: false, error: "Unauthorized. Admin privileges required." };
    }
    const client = createAdminClient();
    const { error } = await client
      .from("exam_categories")
      .delete()
      .eq("id", id);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}


