// app/api/admin/questions/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const supabase = createAdminClient();
    const searchParams = req.nextUrl.searchParams;

    const search = searchParams.get('search') || '';
    const audience = searchParams.get('audience') || 'ALL'; // ALL, STUDENT, ASPIRANT
    const subjectId = searchParams.get('subject_id') || '';
    const classId = searchParams.get('class_id') || '';
    const examId = searchParams.get('exam_id') || '';
    const categoryId = searchParams.get('category_id') || '';
    const difficultyId = searchParams.get('difficulty_id') || '';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('questions')
      .select(
        `
        id,
        question_code,
        statement,
        statement_html,
        explanation,
        question_type,
        marks,
        negative_marks,
        status,
        created_at,
        created_by,
        language:languages(id, name, code),
        difficulty:difficulties(id, name, code),
        creator:users!created_by(
          id,
          email,
          profile:user_profiles(first_name, last_name, display_name, avatar_url),
          roles:user_roles(role:roles(code, name))
        ),
        options:question_options(id, option_key, option_text, option_html, is_correct, sort_order, media_id),
        media:question_media(id, media_type, public_url, storage_key, alt_text),
        subjects:question_subjects(subject:subjects(id, name, code)),
        exams:question_exams(exam:exams(id, name, code, exam_type))
      `,
        { count: 'exact' }
      )
      .eq('is_active', true)
      .eq('status', 'approved')
      .order('created_at', { ascending: false });

    // Search Filter
    if (search) {
      query = query.or(
        `statement.ilike.%${search}%,question_code.ilike.%${search}%`
      );
    }

    // Filter by Difficulty
    if (difficultyId) {
      query = query.eq('difficulty_id', difficultyId);
    }

    query = query.range(from, to);

    const { data: questions, error, count } = await query;

    if (error) {
      console.error('[API /admin/questions GET] Error:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Transform questions to normalize creator profile & taxonomy relationships
    const transformedQuestions = (questions || []).map((q: any) => {
      const profile = q.creator?.profile?.[0] || q.creator?.profile || {};
      const userRoles = q.creator?.roles || [];
      const primaryRole =
        userRoles.find((r: any) => r.role?.code === 'admin')?.role?.code ||
        userRoles[0]?.role?.code ||
        'expert';

      const firstName = profile.first_name || '';
      const lastName = profile.last_name || '';
      const displayName =
        profile.display_name ||
        `${firstName} ${lastName}`.trim() ||
        q.creator?.email?.split('@')[0] ||
        'Creator';

      const subjectObj = q.subjects?.[0]?.subject || {};
      const examObj = q.exams?.[0]?.exam || {};

      // Determine Target Role based on taxonomy associations
      const targetRole = examObj?.id ? 'aspirant' : 'student';

      // Maps option media if present in question_media
      const mappedOptions = (q.options || []).map((opt: any) => {
        const optionMedia = (q.media || []).find(
          (m: any) => m.alt_text === `option_${opt.option_key}`
        );
        return {
          id: opt.id,
          option_key: opt.option_key,
          option_text: opt.option_text || '',
          is_correct: opt.is_correct || false,
          image: optionMedia?.public_url || null,
          sort_order: opt.sort_order || 0,
        };
      }).sort((a: any, b: any) => a.sort_order - b.sort_order);

      const questionMedia = (q.media || []).find(
        (m: any) => m.alt_text === 'question_image' || !m.alt_text
      );
      const explanationMedia = (q.media || []).find(
        (m: any) => m.alt_text === 'explanation_image'
      );

      return {
        id: q.id,
        question_code: q.question_code,
        statement: q.statement || '',
        explanation: q.explanation || '',
        question_type: q.question_type || 'single_choice',
        marks: Number(q.marks || 1),
        negative_marks: Number(q.negative_marks || 0),
        status: q.status || 'draft',
        created_at: q.created_at,
        language: q.language?.name || 'Bengali',
        difficulty: q.difficulty?.name || 'Medium',

        // Taxonomy Metadata for Question Configuration Loading
        target_role: targetRole,
        class_id: subjectObj?.class_id || '',
        class_name: subjectObj?.class_name || 'Class 10',
        subject_id: subjectObj?.id || '',
        subject_name: subjectObj?.name || '',
        exam_id: examObj?.id || '',
        exam_name: examObj?.name || '',
        category_id: examObj?.id || '',
        category_name: examObj?.name || '',

        // Media & Options
        question_image: questionMedia?.public_url || null,
        explanation_image: explanationMedia?.public_url || null,
        options: mappedOptions,
        media: q.media || [],

        // Creator Metadata
        creator: {
          id: q.created_by,
          name: displayName,
          role: primaryRole.toUpperCase(),
          avatar_url: profile.avatar_url || null,
        },
      };
    });

    return NextResponse.json({
      questions: transformedQuestions,
      total: count || 0,
      page,
      limit,
    });
  } catch (err: any) {
    console.error('[API /admin/questions GET] Unexpected Exception:', err);
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
