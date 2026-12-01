"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Layers,
  Send,
  Trash2,
  X,
  Loader2,
  Zap,
  Check,
  Lightbulb,
  Eye,
  Pencil,
  HelpCircle,
  FileText
} from "lucide-react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import toast from "react-hot-toast";

// ─── Reuse the exact same sub-components as Create Question modal ────────────
import QuestionParametersPanel from "@/components/admin/question-bank/modals/question-creator/QuestionParametersPanel";
import QuestionContentWorkspace from "@/components/admin/question-bank/modals/question-creator/QuestionContentWorkspace";

// ─── Reuse the same actions as QuestionBankClient ────────────────────
import { bulkCreateQuestions } from "@/lib/actions/question";
import {
  fetchTaxonomyMetadata,
  type ClassSubjectMappingDto,
  type ExamCategorySubjectMappingDto,
} from "@/lib/api/taxonomy";

// ─── Types ────────────────────────────────────────────────────────────────────
type ContentMode = "text" | "image" | "mixed";

interface DraftOption {
  option_key: string;
  option_text: string;
  option_image_url: string | null;
  is_correct: boolean;
  sort_order: number;
}

interface DraftQuestion {
  id: string;
  // Parameters
  languageId: string;
  difficultyId?: string;
  audience: "student" | "aspirant";
  classId: string;
  subjectId: string;
  examCategoryId: string;
  examSubjectId: string;
  topicId?: string;
  marks: number;
  negativeMarks: number;
  // Content
  contentMode: ContentMode;
  questionText: string;
  questionImage: string | null;
  options: DraftOption[];
  explanationText: string;
  explanationImage: string | null;
}

const BLANK_OPTIONS: DraftOption[] = [
  { option_key: "A", option_text: "", option_image_url: null, is_correct: false, sort_order: 1 },
  { option_key: "B", option_text: "", option_image_url: null, is_correct: false, sort_order: 2 },
  { option_key: "C", option_text: "", option_image_url: null, is_correct: false, sort_order: 3 },
  { option_key: "D", option_text: "", option_image_url: null, is_correct: false, sort_order: 4 },
];

// ─── Draft Card ───────────────────────────────────────────────────────────────
interface DraftCardProps {
  draft: DraftQuestion;
  index: number;
  onRemove: () => void;
  onEdit: () => void;
  onView: () => void;
  isEditing: boolean;
}

function DraftCard({ draft, index, onRemove, onEdit, onView, isEditing }: DraftCardProps) {
  const preview = draft.questionText.trim() || (draft.questionImage ? "[Image Question]" : "Untitled question");
  const correct = draft.options.find(o => o.is_correct)?.option_key ?? "–";
  const isReady = (draft.questionText.trim() || draft.questionImage) &&
    draft.options.every(o => o.option_text.trim() || o.option_image_url) &&
    draft.options.some(o => o.is_correct) &&
    draft.languageId;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      className={`group relative rounded-xl border p-3.5 transition-all ${isEditing ? "border-indigo-500 bg-indigo-500/[0.04] ring-1 ring-indigo-500/20" : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/65 hover:border-slate-350 dark:hover:border-slate-700 hover:shadow-sm"}`}
    >
      <div className="flex items-start gap-2.5">
        <div className={`w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-black shrink-0 mt-0.5 ${isReady ? "bg-emerald-500/15 text-emerald-650 dark:text-emerald-405" : "bg-slate-100 dark:bg-slate-800 text-slate-500"}`}>
          {index + 1}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold text-slate-750 dark:text-slate-300 line-clamp-2 leading-relaxed">{preview}</p>
          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
            <span className={`text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider ${isReady ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400"}`}>
              {isReady ? "Ready" : "Draft"}
            </span>
            <span className="text-[8px] text-slate-400 font-bold uppercase">Ans: {correct}</span>
            <span className="text-[8px] text-slate-400 font-bold">+{draft.marks}/−{draft.negativeMarks}</span>
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onView}
              className="flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[9px] font-black uppercase text-slate-650 dark:text-slate-300 cursor-pointer transition-colors"
            >
              <Eye className="w-2.5 h-2.5" />
              View
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/20 dark:hover:bg-indigo-900/35 text-[9px] font-black uppercase text-indigo-600 dark:text-indigo-400 cursor-pointer transition-colors"
            >
              <Pencil className="w-2.5 h-2.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="ml-auto flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/35 text-[9px] font-black uppercase text-rose-600 dark:text-rose-400 cursor-pointer transition-colors"
            >
              <Trash2 className="w-2.5 h-2.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
interface BulkEntryClientProps {
  role?: "admin" | "expert";
}

export default function BulkEntryClient({ role: initialRole }: BulkEntryClientProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const role = initialRole || (pathname?.includes("/admin") ? "admin" : "expert");
  const backUrl = searchParams?.get("from") ?? (role === "expert" ? "/expert/questions" : "/admin/questions");

  // ── Form state (mirrors QuestionModal exactly) ────────────────────────────
  const [languageId, setLanguageId] = useState("");
  const [difficultyId, setDifficultyId] = useState("");
  const [audience, setAudience] = useState<"student" | "aspirant">("student");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examCategoryId, setExamCategoryId] = useState("");
  const [examSubjectId, setExamSubjectId] = useState("");
  const [topicId, setTopicId] = useState("");
  const [marks, setMarks] = useState(1.00);
  const [negativeMarks, setNegativeMarks] = useState(0.25);
  const [contentMode, setContentMode] = useState<ContentMode>("text");
  const [pendingModeChange, setPendingModeChange] = useState<ContentMode | null>(null);
  const [questionText, setQuestionText] = useState("");
  const [questionImage, setQuestionImage] = useState<string | null>(null);
  const [options, setOptions] = useState<DraftOption[]>(BLANK_OPTIONS.map(o => ({ ...o })));
  const [explanationText, setExplanationText] = useState("");
  const [explanationImage, setExplanationImage] = useState<string | null>(null);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // ── Queue & Edit state ────────────────────────────────────────────────────
  const [queue, setQueue] = useState<DraftQuestion[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [viewingDraft, setViewingDraft] = useState<DraftQuestion | null>(null);

  // ── Queue Pagination state ────────────────────────────────────────────────
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;
  const totalPages = Math.ceil(queue.length / itemsPerPage) || 1;

  // Auto-correct page if items count drops below index limits
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [queue.length, totalPages, currentPage]);

  const paginatedQueue = queue.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // ── Metadata state (same shape as QuestionModal) ──────────────────────────
  const [metadata, setMetadata] = useState<{
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties: Array<{ id: string; name: string; code: string }>;
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string }>;
    subjects: Array<{
      id: string;
      name: string;
      code: string;
      class_ids?: string[];
      exam_category_ids?: string[];
    }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    classSubjects: ClassSubjectMappingDto[];
    examCategorySubjects: ExamCategorySubjectMappingDto[];
  }>({
    languages: [],
    difficulties: [],
    boards: [],
    classes: [],
    exams: [],
    examCategories: [],
    subjects: [],
    topics: [],
    classSubjects: [],
    examCategorySubjects: [],
  });

  // ── Load metadata on mount ────────────────────────────────────────────────
  useEffect(() => {
    let active = true;
    fetchTaxonomyMetadata()
      .then((res) => {
        if (!active) return;
        setMetadata({
          languages:            res.languages            || [],
          difficulties:         res.difficulties         || [],
          boards:               res.boards               || [],
          classes:              res.classes              || [],
          exams:                res.exams                || [],
          examCategories:       res.examCategories       || [],
          subjects:             res.subjects             || [],
          topics:               res.topics               || [],
          classSubjects:        res.classSubjects        || [],
          examCategorySubjects: res.examCategorySubjects || [],
        });
      })
      .catch((err) => {
        console.error("[BulkEntryClient] Failed to load taxonomy metadata:", err);
      });
    return () => {
      active = false;
    };
  }, []);

  // ── Auto-adjust marks for JEE/NEET ───────────────────────────────────────
  useEffect(() => {
    if (audience === "aspirant") {
      const selected = metadata.examCategories.find(c => c.id === examCategoryId);
      if (selected && (selected.code.toLowerCase().includes("jee") || selected.code.toLowerCase().includes("neet"))) {
        setMarks(4.00); setNegativeMarks(1.00);
      } else {
        setMarks(1.00); setNegativeMarks(0.25);
      }
    }
  }, [examCategoryId, audience, metadata.examCategories]);

  // ── Option handlers (same as QuestionModal) ───────────────────────────────
  const handleOptionTextChange = (key: string, text: string) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_text: text } : o));
  };
  const handleOptionImageChange = (key: string, base64: string | null) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_image_url: base64 } : o));
  };
  const handleCorrectOptionSelect = (key: string) => {
    setOptions(prev => prev.map(o => ({ ...o, is_correct: o.option_key === key })));
  };

  // ── Mode switch (same warning logic as QuestionModal) ────────────────────
  const handleModeSwitchRequest = (targetMode: ContentMode) => {
    if (contentMode === targetMode) return;
    const hasTextContent = questionText.trim() !== "" || options.some(o => o.option_text.trim() !== "");
    const hasImageContent = !!questionImage || options.some(o => !!o.option_image_url);
    const willHideText = (targetMode === "image") && hasTextContent;
    const willHideImage = (targetMode === "text") && hasImageContent;
    if (willHideText || willHideImage) {
      setPendingModeChange(targetMode);
    } else {
      setContentMode(targetMode);
    }
  };

  const confirmModeSwitch = () => {
    if (pendingModeChange) { setContentMode(pendingModeChange); setPendingModeChange(null); }
  };

  // ── Validation (same as QuestionModal) ───────────────────────────────────
  const getErrorsMap = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!languageId) errs.languageId = "Language selection is required.";
    if (audience === "student") {
      if (!classId) errs.classId = "Class selection is required.";
      if (!subjectId) errs.subjectId = "Subject mapping is required.";
    } else {
      if (!examCategoryId) errs.examCategoryId = "Exam Category selection is required.";
      if (!examSubjectId) errs.examSubjectId = "Exam Subject mapping is required.";
    }
    if ((contentMode === "text" || contentMode === "mixed") && !questionText.trim())
      errs.questionText = "Question text is required.";
    if ((contentMode === "image" || contentMode === "mixed") && !questionImage)
      errs.questionImage = "Question image is required.";
    options.forEach(opt => {
      const k = `option_${opt.option_key}`;
      if ((contentMode === "text" || contentMode === "mixed") && !opt.option_text.trim())
        errs[k] = `Option ${opt.option_key} text is required.`;
      if ((contentMode === "image" || contentMode === "mixed") && !opt.option_image_url)
        errs[k] = `Option ${opt.option_key} image is required.`;
    });
    if (!options.some(o => o.is_correct)) errs.correctAnswer = "Correct answer is required.";
    return errs;
  };

  const errors = getErrorsMap();
  const hasErrors = Object.keys(errors).length > 0;
  const validationMessage = (hasAttemptedSubmit && hasErrors) ? "Please resolve all fields marked in red." : null;

  // ── Reset form ────────────────────────────────────────────────────────────
  const resetForm = () => {
    setHasAttemptedSubmit(false);
    setLanguageId(""); setAudience("student");
    setClassId(""); setSubjectId("");
    setExamCategoryId(""); setExamSubjectId("");
    setTopicId("");
    setMarks(1.00); setNegativeMarks(0.25);
    setContentMode("text");
    setQuestionText(""); setQuestionImage(null);
    setOptions(BLANK_OPTIONS.map(o => ({ ...o })));
    setExplanationText(""); setExplanationImage(null);
  };

  // ── Add or Update Draft Question ─────────────────────────────────────────
  const handleAddToQueue = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    if (hasErrors) {
      toast.error("Validation failed. Please fill all required fields.");
      return;
    }

    if (editingId) {
      // Update existing draft question
      setQueue(prev => prev.map(q => q.id === editingId ? {
        ...q,
        languageId, difficultyId, audience, classId, subjectId,
        examCategoryId, examSubjectId, topicId, marks, negativeMarks,
        contentMode,
        questionText, questionImage,
        options: options.map(o => ({ ...o })),
        explanationText, explanationImage,
      } : q));
      setEditingId(null);
      resetForm();
      toast.success("Question updated successfully!", { icon: "✅" });
    } else {
      // Add new draft question
      const draft: DraftQuestion = {
        id: crypto.randomUUID(),
        languageId, difficultyId, audience, classId, subjectId,
        examCategoryId, examSubjectId, topicId, marks, negativeMarks,
        contentMode,
        questionText, questionImage,
        options: options.map(o => ({ ...o })),
        explanationText, explanationImage,
      };
      setQueue(prev => [...prev, draft]);
      resetForm();
      toast.success("Question added to queue!", { icon: "✅" });
    }
  }, [editingId, hasErrors, languageId, difficultyId, audience, classId, subjectId, examCategoryId, examSubjectId, topicId, marks, negativeMarks, contentMode, questionText, questionImage, options, explanationText, explanationImage]);

  // ── Load draft for editing ────────────────────────────────────────────────
  const handleEditDraft = (d: DraftQuestion) => {
    setEditingId(d.id);
    setLanguageId(d.languageId);
    setDifficultyId(d.difficultyId || "");
    setAudience(d.audience);
    setClassId(d.classId);
    setSubjectId(d.subjectId);
    setExamCategoryId(d.examCategoryId);
    setExamSubjectId(d.examSubjectId);
    setTopicId(d.topicId || "");
    setMarks(d.marks);
    setNegativeMarks(d.negativeMarks);
    setContentMode(d.contentMode);
    setQuestionText(d.questionText);
    setQuestionImage(d.questionImage);
    setOptions(d.options.map(o => ({ ...o })));
    setExplanationText(d.explanationText);
    setExplanationImage(d.explanationImage);
    setHasAttemptedSubmit(false);
    
    // Jump pagination page to where the edited draft is if not visible,
    // though the user just clicks it, it's a nice experience
    toast.success(`Loaded question details into workspace`);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    resetForm();
    toast.success("Editor reset");
  };

  // ── Submit all to DB ─────────────────────────────────────────────────────
  const handleSubmitAll = async () => {
    if (queue.length === 0) {
      toast.error("Queue is empty.");
      return;
    }

    // Validate that all questions in queue have mandatory parameters and content
    const unreadyIdx = queue.findIndex(q => {
      const hasStatement = (q.contentMode === "image" ? !!q.questionImage : !!q.questionText.trim()) || !!q.questionImage;
      const allOptionsValid = q.options.length === 4 && q.options.every(o => o.option_text.trim() || o.option_image_url);
      const hasCorrect = q.options.some(o => o.is_correct);
      const hasLanguage = !!q.languageId;
      const hasTarget = q.audience === "student" ? (!!q.classId && !!q.subjectId) : (!!q.examCategoryId && !!q.examSubjectId);
      return !hasStatement || !allOptionsValid || !hasCorrect || !hasLanguage || !hasTarget;
    });

    if (unreadyIdx !== -1) {
      toast.error(`Question #${unreadyIdx + 1} is incomplete. Please check required parameters and options.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const payloadQuestions = queue.map(q => {
        let serializedStatement: string;
        if (q.contentMode === "image") {
          serializedStatement = JSON.stringify({ text: "", image: q.questionImage || "" });
        } else if (q.contentMode === "mixed") {
          serializedStatement = JSON.stringify({ text: q.questionText.trim(), image: q.questionImage || "" });
        } else {
          serializedStatement = q.questionText.trim();
        }

        let serializedExplanation: string | undefined = undefined;
        if (q.contentMode === "image" && q.explanationImage) {
          serializedExplanation = JSON.stringify({ text: "", image: q.explanationImage });
        } else if (q.contentMode === "mixed" && (q.explanationText || q.explanationImage)) {
          serializedExplanation = JSON.stringify({ text: q.explanationText.trim(), image: q.explanationImage || "" });
        } else if (q.explanationText.trim()) {
          serializedExplanation = q.explanationText.trim();
        }

        return {
          question_type: "single_choice",
          statement: serializedStatement,
          image_url: q.questionImage || undefined,
          explanation: serializedExplanation,
          language_id: q.languageId,
          difficulty_id: q.difficultyId || undefined,
          marks: q.marks,
          negative_marks: q.negativeMarks,
          audience: q.audience,
          class_id: q.audience === "student" ? q.classId : null,
          subject_id: q.audience === "student" ? q.subjectId : q.examSubjectId,
          topic_id: q.topicId || null,
          exam_category_id: q.audience === "aspirant" ? q.examCategoryId : null,
          exam_id: q.audience === "aspirant" ? q.examCategoryId : null,
          options: q.options.map(o => ({
            option_key: o.option_key,
            option_text: (q.contentMode === "text" || q.contentMode === "mixed") ? o.option_text.trim() : "",
            option_image_url: (q.contentMode === "image" || q.contentMode === "mixed") ? o.option_image_url : null,
            is_correct: o.is_correct,
            sort_order: o.sort_order
          }))
        };
      });

      const res = await bulkCreateQuestions({
        questions: payloadQuestions,
        autoApprove: role === "admin",
        source: "bulk_entry"
      });

      if (res.success) {
        toast.success(
          role === "admin"
            ? `Successfully created ${res.imported ?? queue.length} question(s)!`
            : `${res.imported ?? queue.length} question(s) submitted for Admin review!`
        );
        setQueue([]);
        router.push(backUrl);
      } else {
        toast.error(res.error || "Failed to submit questions.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const readyCount = queue.filter(q =>
    (q.questionText.trim() || q.questionImage) &&
    q.options.every(o => o.option_text.trim() || o.option_image_url) &&
    q.options.some(o => o.is_correct) &&
    q.languageId
  ).length;

  return (
    <div className="w-full flex flex-col lg:flex-row gap-4 p-0">

      {/* ── LEFT: Parameters Panel — exact same as Create Question ── */}
      <div
        className="w-full lg:w-[280px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950"
      >
        {/* Panel header */}
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-950 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          {/* Back button */}
          <button
            onClick={() => router.push(backUrl)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 transition-all mb-4 w-full justify-start cursor-pointer border border-slate-200/40 dark:border-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1" />
            Back to Questions
          </button>

          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
              <Zap className="w-3 h-3 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-black text-slate-800 dark:text-white leading-none">Question Builder</p>
              <p className="text-[8.5px] font-bold text-indigo-500 uppercase tracking-widest mt-0.5">Fast Mode</p>
            </div>
          </div>
        </div>

        <div className="w-full">
          {/* Reuse exact QuestionParametersPanel */}
          <QuestionParametersPanel
            languageId={languageId}
            setLanguageId={setLanguageId}
            difficultyId={difficultyId}
            setDifficultyId={setDifficultyId}
            audience={audience}
            setAudience={setAudience}
            classId={classId}
            setClassId={setClassId}
            subjectId={subjectId}
            setSubjectId={setSubjectId}
            examCategoryId={examCategoryId}
            setExamCategoryId={setExamCategoryId}
            examSubjectId={examSubjectId}
            setExamSubjectId={setExamSubjectId}
            topicId={topicId}
            setTopicId={setTopicId}
            metadata={metadata}
            errors={errors}
            hasAttemptedSubmit={hasAttemptedSubmit}
            marks={marks}
            setMarks={setMarks}
            negativeMarks={negativeMarks}
            setNegativeMarks={setNegativeMarks}
          />
        </div>
      </div>

      {/* ── CENTER: Content Workspace ─ */}
      <div
        className="flex-1 min-w-0 bg-slate-50/30 dark:bg-slate-950/30"
      >
        {/* Workspace edit banner */}
        {editingId && (
          <div className="px-6 py-2.5 bg-indigo-600/10 border-b border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center justify-between">
            <span>Currently Editing Question Draft</span>
            <button onClick={handleCancelEdit} className="px-2 py-0.5 rounded bg-indigo-600/25 hover:bg-indigo-600/40 text-[10px] font-black uppercase text-indigo-700 dark:text-indigo-300">
              Cancel Edit
            </button>
          </div>
        )}

        {/* Reuse exact QuestionContentWorkspace.
            onSubmit = "Add to Queue", onCancel = clear form, onClose = go back.
            Pass showCloseButton={false} to satisfy the user's specific request. */}
        <QuestionContentWorkspace
          contentMode={contentMode}
          setContentMode={handleModeSwitchRequest}
          questionText={questionText}
          setQuestionText={setQuestionText}
          questionImage={questionImage}
          setQuestionImage={setQuestionImage}
          options={options}
          handleOptionTextChange={handleOptionTextChange}
          handleOptionImageChange={handleOptionImageChange}
          handleCorrectOptionSelect={handleCorrectOptionSelect}
          explanationText={explanationText}
          setExplanationText={setExplanationText}
          explanationImage={explanationImage}
          setExplanationImage={setExplanationImage}
          errors={errors}
          hasAttemptedSubmit={hasAttemptedSubmit}
          onClose={() => router.push(backUrl)}
          onSubmit={handleAddToQueue}
          onCancel={editingId ? handleCancelEdit : resetForm}
          isSubmitting={false}
          mode={editingId ? "edit" : "create"}
          validationMessage={validationMessage}
          showCloseButton={false}
        />

        {/* Mode switch confirmation overlay — same as QuestionModal */}
        <AnimatePresence>
          {pendingModeChange && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm" onClick={() => setPendingModeChange(null)} />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative w-full max-w-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-xl space-y-4 z-10"
              >
                <div className="flex items-center gap-3 select-none">
                  <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                    <ArrowLeftRight className="w-5 h-5" />
                  </div>
                  <div className="space-y-0.5">
                    <h4 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">Confirm Mode Switch</h4>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">Content warning</p>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-medium">
                  Switching content mode may hide some content already entered. Your data is preserved in draft state and won&apos;t be deleted.
                </p>
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setPendingModeChange(null)}
                    className="px-3.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors cursor-pointer">
                    Cancel
                  </button>
                  <button type="button" onClick={confirmModeSwitch}
                    className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-all cursor-pointer">
                    Continue
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* ── RIGHT: Draft Queue Sidebar ── */}
      <div className="w-full lg:w-[280px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-950">

        {/* Sidebar header */}
        <div className="sticky top-0 z-10 bg-white dark:bg-slate-950 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-[10px] font-black text-slate-500 dark:text-slate-500 uppercase tracking-widest">Draft Queue</span>
              {queue.length > 0 && (
                <span className="text-[9px] font-black bg-indigo-600 text-white px-1.5 py-0.5 rounded-full">{queue.length}</span>
              )}
            </div>
            {readyCount > 0 && (
              <span className="text-[8px] font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.5 rounded uppercase tracking-wider">
                {readyCount} ready
              </span>
            )}
          </div>
        </div>

        {/* Draft list */}
        <div className="p-3 space-y-2.5">
          <AnimatePresence mode="popLayout">
            {queue.length === 0 ? (
              <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center py-14 text-center gap-3"
              >
                <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <Layers className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500">Queue is empty</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Fill the form and click<br/>&ldquo;Add to Queue&rdquo;</p>
                </div>
              </motion.div>
            ) : (
              paginatedQueue.map((q, i) => {
                const globalIndex = (currentPage - 1) * itemsPerPage + i;
                return (
                  <DraftCard
                    key={q.id}
                    draft={q}
                    index={globalIndex}
                    isEditing={editingId === q.id}
                    onRemove={() => {
                      setQueue(prev => prev.filter(d => d.id !== q.id));
                      if (editingId === q.id) {
                        setEditingId(null);
                        resetForm();
                      }
                      toast.success("Removed from queue.");
                    }}
                    onEdit={() => handleEditDraft(q)}
                    onView={() => setViewingDraft(q)}
                  />
                );
              })
            )}
          </AnimatePresence>
        </div>

        {/* Queue Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-2 border-t border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/30 text-[10px] font-black uppercase tracking-wider select-none shrink-0">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-40 cursor-pointer text-slate-700 dark:text-slate-300 font-bold"
            >
              Prev
            </button>
            <span className="text-slate-500 dark:text-slate-400 font-bold">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              className="px-2 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-40 cursor-pointer text-slate-700 dark:text-slate-300 font-bold"
            >
              Next
            </button>
          </div>
        )}

        {/* Sidebar footer */}
        {queue.length > 0 && (
          <div className="px-4 py-4 border-t border-slate-100 dark:border-slate-800 space-y-2 shrink-0">
            <button type="button" onClick={handleSubmitAll} disabled={isSubmitting}
              className="w-full h-10 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Submit All ({queue.length})
            </button>
            <button type="button" onClick={() => { setQueue([]); setEditingId(null); resetForm(); toast.success("Queue cleared."); }}
              className="w-full h-8 flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 text-xs font-bold transition-all cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear All
            </button>
          </div>
        )}
      </div>

      {/* ── Viewing Draft Details Lightbox Modal ── */}
      <AnimatePresence>
        {viewingDraft && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-text">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewingDraft(null)}
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity duration-200"
            />

            {/* Modal Dialog */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              className="relative w-full max-w-3xl max-h-[calc(100vh-40px)] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden text-slate-900 dark:text-slate-100"
            >
              {/* Header */}
              <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/40">
                    DRAFT-{queue.findIndex(q => q.id === viewingDraft.id) + 1}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded border border-indigo-500/20 bg-indigo-500/10 text-indigo-500 uppercase shrink-0">
                    DRAFT
                  </span>
                  {viewingDraft.languageId && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-500 border border-transparent">
                      {metadata.languages.find(l => l.id === viewingDraft.languageId)?.name || "Language"}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setViewingDraft(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                
                {/* Question Statement */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                    Question Statement
                  </h4>
                  <div className="space-y-3 bg-slate-500/5 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-900/60">
                    {viewingDraft.questionText && (
                      <div className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 leading-relaxed break-words whitespace-pre-wrap">
                        {viewingDraft.questionText}
                      </div>
                    )}
                    {viewingDraft.questionImage && (
                      <div className="max-w-md w-full border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs bg-slate-100 dark:bg-slate-900 p-1 select-none">
                        <img
                          src={viewingDraft.questionImage}
                          alt="Question statement visual"
                          className="w-full max-h-56 object-contain rounded-lg"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Options Grid */}
                <div className="space-y-3">
                  <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                    Options & Correct Answer
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {viewingDraft.options.map((opt) => {
                      const isOptionCorrect = opt.is_correct;
                      const optionHasImage = !!opt.option_image_url;
                      
                      return (
                        <div
                          key={opt.option_key}
                          className={`p-4 border rounded-2xl flex flex-col justify-between gap-3 transition-all duration-200 ${
                            isOptionCorrect
                              ? "border-emerald-500/50 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400 shadow-sm"
                              : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-350"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center border shrink-0 ${
                                isOptionCorrect
                                  ? "bg-emerald-500 border-emerald-400 text-white shadow-sm"
                                  : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {opt.option_key}
                            </span>
                            {opt.option_text && (
                              <div className="text-xs font-semibold flex-1 leading-normal">
                                {opt.option_text}
                              </div>
                            )}
                            {isOptionCorrect && <Check className="w-4 h-4 text-emerald-500 shrink-0 ml-auto" />}
                          </div>

                          {optionHasImage && (
                            <div className="w-full border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-900/60 p-1 select-none">
                              <img
                                src={opt.option_image_url!}
                                alt={`Option ${opt.option_key} visual`}
                                className="w-full max-h-36 object-contain rounded-md"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Explanation Section */}
                {(() => {
                  if (!viewingDraft.explanationText && !viewingDraft.explanationImage) return null;
                  
                  return (
                    <div className="space-y-3">
                      <h4 className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest flex items-center gap-1.5 select-none">
                        <FileText className="w-3.5 h-3.5 text-indigo-400" />
                        Step-by-Step Explanation
                      </h4>
                      <div className="space-y-3 bg-emerald-500/5 border border-emerald-500/10 p-4 rounded-xl">
                        {viewingDraft.explanationText && (
                          <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed break-words font-semibold">
                            {viewingDraft.explanationText}
                          </div>
                        )}
                        {viewingDraft.explanationImage && (
                          <div className="max-w-md w-full border border-emerald-500/20 rounded-xl overflow-hidden bg-white dark:bg-slate-950 p-1 select-none shadow-xs">
                            <img
                              src={viewingDraft.explanationImage}
                              alt="Explanation visual"
                              className="w-full max-h-56 object-contain rounded-lg"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Metadata Properties */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 border border-slate-200/60 dark:border-slate-800 bg-slate-500/5 dark:bg-slate-900/10 rounded-xl space-y-3">
                    <h5 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 pb-1.5 select-none">
                      Question Configuration
                    </h5>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Audience</span>
                        <span className="font-semibold dark:text-slate-200 truncate block uppercase">
                          {viewingDraft.audience}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Marking (Correct/Wrong)</span>
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          +{viewingDraft.marks} / -{viewingDraft.negativeMarks}
                        </span>
                      </div>
                      {viewingDraft.audience === "student" ? (
                        <>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Class</span>
                            <span className="font-semibold dark:text-slate-200 truncate block">
                              {metadata.classes.find(c => c.id === viewingDraft.classId)?.name || "Not Specified"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Subject</span>
                            <span className="font-semibold dark:text-slate-200 truncate block">
                              {metadata.subjects.find(s => s.id === viewingDraft.subjectId)?.name || "Not Specified"}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Exam Category</span>
                            <span className="font-semibold dark:text-slate-200 truncate block">
                              {metadata.examCategories.find(e => e.id === viewingDraft.examCategoryId)?.name || "Not Specified"}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block text-[10px] select-none">Exam Subject</span>
                            <span className="font-semibold dark:text-slate-200 truncate block">
                              {metadata.subjects.find(s => s.id === viewingDraft.examSubjectId)?.name || "Not Specified"}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Footer Actions */}
              <div className="p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/10 flex justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewingDraft(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 cursor-pointer transition-colors"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleEditDraft(viewingDraft);
                    setViewingDraft(null);
                  }}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
                >
                  Edit Question
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
