// app/api/admin/taxonomy/options/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  try {
    const supabase = createAdminClient();
    const searchParams = req.nextUrl.searchParams;

    const classId = searchParams.get('class_id') || '';
    const examId = searchParams.get('exam_id') || '';

    // Fetch Languages
    const { data: languages } = await supabase
      .from('languages')
      .select('id, name, code')
      .eq('status', 'active')
      .order('name');

    // Fetch Difficulties
    const { data: difficulties } = await supabase
      .from('difficulties')
      .select('id, name, code')
      .order('weight');

    // Fetch Classes
    const { data: classes } = await supabase
      .from('classes')
      .select('id, name, code')
      .eq('status', 'active')
      .order('sort_order');

    // Fetch Subjects
    let subjectsQuery = supabase
      .from('subjects')
      .select('id, name, code')
      .eq('status', 'active')
      .order('name');

    const { data: subjects } = await subjectsQuery;

    // Fetch Exams & Categories
    const { data: exams } = await supabase
      .from('exams')
      .select('id, name, code, exam_type')
      .eq('status', 'active')
      .order('name');

    let categoriesQuery = supabase
      .from('exam_categories')
      .select('id, exam_id, name, code')
      .eq('status', 'active')
      .order('name');

    if (examId) {
      categoriesQuery = categoriesQuery.eq('exam_id', examId);
    }

    const { data: categories } = await categoriesQuery;

    return NextResponse.json({
      languages: languages || [],
      difficulties: difficulties || [],
      classes: classes || [],
      subjects: subjects || [],
      exams: exams || [],
      categories: categories || [],
    });
  } catch (err: any) {
    console.error('[API /admin/taxonomy/options GET] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
