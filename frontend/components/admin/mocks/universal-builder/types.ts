export type SessionType = 'mock' | 'quiz';
export type TargetAudience = 'student' | 'aspirant' | 'all';
export type BuilderDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Mixed';

export interface TaxonomyOption {
  id: string;
  name: string;
  code?: string;
}

export interface BuilderMetadataOptions {
  subjects: TaxonomyOption[];
  classes: TaxonomyOption[];
  exams: TaxonomyOption[];
  examCategories: TaxonomyOption[];
  languages: TaxonomyOption[];
  difficulties: TaxonomyOption[];
}

export interface SessionConfigSummary {
  title: string;
  description: string;
  instructions: string;
  sessionType: SessionType;
  language: string;
  languageId: string;
  targetRole: TargetAudience;
  targetAudienceLabel: string;
  subjectId: string;
  subject: string;
  classId: string;
  classLevel: string;
  examId: string;
  examCategoryId: string;
  examCategory: string;
  difficulty: BuilderDifficulty;
  marksPerQuestion: string;
  negativeMarks: string;
  durationMins: number;
  passingPercentage: number;
  visibility: 'public' | 'private';
  venue?: string;
  profileImageUrl?: string | null;
  bannerImageUrl?: string | null;
}

export interface SessionScheduleConfig {
  examType: 'scheduled' | 'instant';
  examDate: string;
  startTime: string;
  graceTimeMins: number;
  randomQuestionOrder: boolean;
  randomOptionOrder: boolean;
  calculatorAllowed: boolean;
  venue: string;
  registrationStart: string;
  registrationEnd: string;
  maxParticipants: string;
  resultVisibility: 'immediately' | 'after_review' | 'specific_date';
  resultDate?: string;
  showExplanation: boolean;
  allowReattempt: boolean;
  sendNotification: boolean;
  publishingAction: 'direct' | 'draft' | 'approval';
  profileImageUrl: string | null;
  bannerImageUrl: string | null;
}

export interface UniversalQuestionOption {
  key: string;
  text: string;
  isCorrect: boolean;
}

export type QuestionReservationStatus = 'reserved' | 'pending' | 'unreserved' | 'conflict';

export interface UniversalQuestionItem {
  id: string;
  code: string;
  type: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  statement: string;
  explanation?: string | null;
  options: UniversalQuestionOption[];
  subject: string;
  classLevel: string;
  language: string;
  positiveMarks: number;
  negativeMarks: number;
  isReserved: boolean;
  reservationStatus?: QuestionReservationStatus;
  created_by?: string | null;
  creator_name?: string | null;
  reservedBySessionId?: string | null;
  reservedBySessionCode?: string | null;
  reservedBySessionTitle?: string | null;
  reservedLockReason?: string | null;
  isManual?: boolean;
}

export function formatAudienceLabel(role?: string | null): string {
  if (role === 'student') return 'Students Only';
  if (role === 'aspirant') return 'Aspirants Only';
  return 'Student + Aspirant';
}

export function normalizeDifficultyLabel(val?: string | null): 'Easy' | 'Medium' | 'Hard' {
  const lower = String(val || '').toLowerCase();
  if (lower.includes('easy')) return 'Easy';
  if (lower.includes('hard')) return 'Hard';
  return 'Medium';
}

export function normalizeQuestionTypeLabel(val?: string | null): string {
  const upper = String(val || 'SINGLE_CHOICE').toUpperCase();
  if (upper === 'TRUE_FALSE' || upper === 'TF') return 'TF';
  if (upper === 'MULTIPLE_CHOICE' || upper === 'MSQ') return 'MSQ';
  if (upper === 'SINGLE_CHOICE' || upper === 'MCQ') return 'MCQ';
  return upper;
}

export function mapApiQuestionToUniversal(q: any): UniversalQuestionItem {
  return {
    id: String(q.id),
    code: q.question_code || q.unique_id || 'Q#Bank',
    type: normalizeQuestionTypeLabel(q.question_type),
    difficulty: normalizeDifficultyLabel(q.difficulty_name || q.difficulty),
    statement: q.statement || q.question_text || '',
    explanation: q.explanation || null,
    options: Array.isArray(q.options)
      ? q.options.map((opt: any, idx: number) => ({
          key: opt.option_key || String.fromCharCode(65 + idx),
          text: opt.option_text || '',
          isCorrect: Boolean(opt.is_correct),
        }))
      : [],
    subject: q.subject_name || q.subject || 'General',
    classLevel: q.class_name || q.category || 'All Classes',
    language: q.language_name || 'Bengali',
    positiveMarks: Number(q.marks ?? 1),
    negativeMarks: Number(q.negative_marks ?? 0),
    isReserved: Boolean(q.is_reserved),
    reservationStatus: q.is_reserved ? 'reserved' : 'unreserved',
    created_by: q.created_by || null,
    creator_name: q.creator_name || q.author_name || null,
    reservedBySessionId: q.reserved_by_session_id || null,
    reservedBySessionCode: q.reserved_by_session_code || null,
    reservedBySessionTitle: q.reserved_by_session_title || null,
    reservedLockReason: q.reserved_lock_reason || null,
    isManual: false,
  };
}

export function mapMockQuestionToUniversal(mq: any): UniversalQuestionItem {
  const q = mq?.question || mq?.questions || mq;
  return {
    id: String(mq?.question_id || q?.id),
    code: q?.question_code || 'Q#Attached',
    type: normalizeQuestionTypeLabel(q?.question_type),
    difficulty: normalizeDifficultyLabel(q?.difficulty?.name || q?.difficulty_name),
    statement: q?.statement || '',
    explanation: q?.explanation || null,
    options: Array.isArray(q?.options)
      ? q.options.map((opt: any, idx: number) => ({
          key: opt.option_key || String.fromCharCode(65 + idx),
          text: opt.option_text || '',
          isCorrect: Boolean(opt.is_correct),
        }))
      : [],
    subject: q?.subject?.name || 'General',
    classLevel: q?.class_info?.name || 'All Classes',
    language: q?.language?.name || 'Bengali',
    positiveMarks: Number(mq?.marks_override ?? q?.marks ?? 1),
    negativeMarks: Number(mq?.negative_marks_override ?? q?.negative_marks ?? 0),
    isReserved: Boolean(mq?.is_locked ?? true),
    reservationStatus: mq?.is_locked ? 'reserved' : 'unreserved',
    created_by: q?.created_by || null,
    creator_name: q?.creator_name || null,
    reservedBySessionId: mq?.mock_id || null,
    reservedLockReason: mq?.lock_reason || null,
    isManual: false,
  };
}
