"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeftRight, X, Sparkles } from "lucide-react";
import { Question, QuestionType } from "@/types/question";
import toast from "react-hot-toast";

// Sub-components
import QuestionParametersPanel from "./question-creator/QuestionParametersPanel";
import QuestionContentWorkspace, { ContentMode } from "./question-creator/QuestionContentWorkspace";

interface QuestionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (formData: any) => Promise<void>;
  isSubmitting: boolean;
  mode: "create" | "edit";
  question?: Question | null;
  metadata: {
    languages: Array<{ id: string; name: string; code: string }>;
    difficulties: Array<{ id: string; name: string; code: string }>;
    boards: Array<{ id: string; name: string; code: string }>;
    classes: Array<{ id: string; name: string; code: string }>;
    exams: Array<{ id: string; name: string; code: string }>;
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string; exams?: any }>;
    subjects: Array<{ id: string; name: string; code: string }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    mocks?: Array<{ id: string; title: string; mock_code: string; scheduled_at?: string; starts_at?: string; status?: string }>;
  };
}

// Helper to parse content which might be serialized JSON or plain text
const parseContent = (val: string | null) => {
  if (!val) return { text: "", image: "" };
  const trimmed = val.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const parsed = JSON.parse(trimmed);
      return {
        text: parsed.text || "",
        image: parsed.image || ""
      };
    } catch {
      // not valid JSON
    }
  }
  return { text: val, image: "" };
};

export default function QuestionModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  mode,
  question,
  metadata
}: QuestionModalProps) {
  // --- STATE ---
  // Step A: Question Session Type
  const [sessionType, setSessionType] = useState<"quiz" | "mock">("quiz");
  const [mockId, setMockId] = useState("");

  // Step B: Language
  const [languageId, setLanguageId] = useState("");

  // Step B.1: Difficulty
  const [difficultyId, setDifficultyId] = useState("");

  // Step C: Audience & Taxonomy
  const [audience, setAudience] = useState<"student" | "aspirant">("student");
  
  // Student Flow
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  
  // Aspirant Flow
  const [examCategoryId, setExamCategoryId] = useState("");
  const [examSubjectId, setExamSubjectId] = useState("");

  // Scoring
  const [marks, setMarks] = useState(1.00);
  const [negativeMarks, setNegativeMarks] = useState(0.25);

  // Step D: Collapsible Parameters Panel state
  const [isParamsCollapsed, setIsParamsCollapsed] = useState(false);

  // Content Mode
  const [contentMode, setContentMode] = useState<ContentMode>("text");
  const [pendingModeChange, setPendingModeChange] = useState<ContentMode | null>(null);

  // Statement inputs
  const [questionText, setQuestionText] = useState("");
  const [questionImage, setQuestionImage] = useState<string | null>(null);
  const [questionImageMediaId, setQuestionImageMediaId] = useState<string | null>(null);

  // Options inputs
  const [options, setOptions] = useState<Array<{
    option_key: string;
    option_text: string;
    option_image_url?: string | null;
    media_id?: string | null;
    is_correct: boolean;
    sort_order: number;
  }>>([
    { option_key: "A", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 1 },
    { option_key: "B", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 2 },
    { option_key: "C", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 3 },
    { option_key: "D", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 4 }
  ]);

  // Explanation inputs
  const [explanationText, setExplanationText] = useState("");
  const [explanationImage, setExplanationImage] = useState<string | null>(null);
  const [explanationImageMediaId, setExplanationImageMediaId] = useState<string | null>(null);

  const handleQuestionImageChange = (url: string | null, mediaId?: string) => {
    setQuestionImage(url);
    if (mediaId) setQuestionImageMediaId(mediaId);
    else if (!url) setQuestionImageMediaId(null);
  };

  const handleExplanationImageChange = (url: string | null, mediaId?: string) => {
    setExplanationImage(url);
    if (mediaId) setExplanationImageMediaId(mediaId);
    else if (!url) setExplanationImageMediaId(null);
  };

  // Validation submission tracker
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // --- Reset / Prepopulate State logic ---
  useEffect(() => {
    setHasAttemptedSubmit(false);
    setIsParamsCollapsed(false);

    if (mode === "edit" && question) {
      setSessionType((question.session_type as any) === "mock" ? "mock" : "quiz");
      setMockId((question as any).mock_id || (question as any).bucket_id || "");
      setLanguageId(question.language_id || "");
      setDifficultyId(question.difficulty_id || metadata.difficulties[1]?.id || metadata.difficulties[0]?.id || "");
      
      // Determine if student or aspirant question
      if (question.exam_id || question.exam_category_id) {
        setAudience("aspirant");
        setExamCategoryId(question.exam_category_id || question.exam_id || "");
        setExamSubjectId(question.subject_id || "");
        setClassId("");
        setSubjectId("");
      } else {
        setAudience("student");
        setClassId(question.class_id || "");
        setSubjectId(question.subject_id || "");
        setExamCategoryId("");
        setExamSubjectId("");
      }

      // Parse Statement
      const parsedStatement = parseContent(question.statement);
      setQuestionText(parsedStatement.text);
      setQuestionImage(parsedStatement.image || null);

      // Parse Explanation
      const parsedExplanation = parseContent(question.explanation);
      setExplanationText(parsedExplanation.text);
      setExplanationImage(parsedExplanation.image || null);

      // Determine content mode based on parsed data
      if (parsedStatement.text && parsedStatement.image) {
        setContentMode("mixed");
      } else if (parsedStatement.image) {
        setContentMode("image");
      } else {
        setContentMode("text");
      }

      // Parse Options
      if (question.options && question.options.length > 0) {
        const mapped = ["A", "B", "C", "D"].map((key, idx) => {
          const existing = question.options?.find(o => o.option_key === key);
          return {
            option_key: key,
            option_text: existing?.option_text || "",
            option_image_url: existing?.option_image_url || null,
            media_id: existing?.media_id || null,
            is_correct: existing?.is_correct || false,
            sort_order: idx + 1
          };
        });
        setOptions(mapped);
      }

      // Marks
      setMarks(question.marks ?? 1.00);
      setNegativeMarks(question.negative_marks ?? 0.25);

    } else {
      // Defaults for create mode
      setSessionType("quiz");
      setMockId("");
      // Default to first active language if available
      setLanguageId(metadata.languages[0]?.id || "");
      setDifficultyId(metadata.difficulties[1]?.id || metadata.difficulties[0]?.id || "");
      setAudience("student");
      setClassId(metadata.classes[0]?.id || "");
      setSubjectId("");
      setExamCategoryId("");
      setExamSubjectId("");
      setContentMode("text");
      setQuestionText("");
      setQuestionImage(null);
      setQuestionImageMediaId(null);
      setExplanationText("");
      setExplanationImage(null);
      setExplanationImageMediaId(null);
      setOptions([
        { option_key: "A", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "", option_image_url: null, media_id: null, is_correct: false, sort_order: 4 }
      ]);
      setMarks(1.00);
      setNegativeMarks(0.25);
    }
  }, [mode, question, isOpen, metadata.languages, metadata.classes, metadata.difficulties]);

  // Adjust default marks when competitive exams category changes
  useEffect(() => {
    if (mode === "create" && audience === "aspirant") {
      const selected = metadata.examCategories.find(c => c.id === examCategoryId);
      if (selected && (selected.code.toLowerCase().includes("jee") || selected.code.toLowerCase().includes("neet"))) {
        setMarks(4.00);
        setNegativeMarks(1.00);
      } else {
        setMarks(1.00);
        setNegativeMarks(0.25);
      }
    }
  }, [examCategoryId, audience, mode, metadata.examCategories]);

  // Option Handlers
  const handleOptionTextChange = (key: string, text: string) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_text: text } : o));
  };

  const handleOptionImageChange = (key: string, url: string | null, mediaId?: string | null) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_image_url: url, media_id: mediaId !== undefined ? mediaId : o.media_id } : o));
  };

  const handleCorrectOptionSelect = (key: string) => {
    setOptions(prev => prev.map(o => ({
      ...o,
      is_correct: o.option_key === key
    })));
  };

  // Warning check when switching Content Mode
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
    if (pendingModeChange) {
      setContentMode(pendingModeChange);
      setPendingModeChange(null);
    }
  };

  // Construct Validation Error Map
  const getErrorsMap = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!languageId) errs.languageId = "Language selection is required.";
    if (!difficultyId) errs.difficultyId = "Difficulty selection is required.";
    
    if (audience === "student") {
      if (!classId) errs.classId = "Academic Class selection is required.";
      if (!subjectId) errs.subjectId = "Subject mapping is required.";
    } else {
      if (!examCategoryId) errs.examCategoryId = "Exam Category selection is required.";
      if (!examSubjectId) errs.examSubjectId = "Subject mapping is required.";
    }

    if (contentMode === "text" || contentMode === "mixed") {
      if (!questionText.trim()) errs.questionText = "Question statement text is required.";
    }
    if (contentMode === "image") {
      if (!questionImage) errs.questionImage = "Question diagram/image upload is required.";
    }

    options.forEach(opt => {
      const key = `option_${opt.option_key}`;
      if (contentMode === "text") {
        if (!opt.option_text.trim()) errs[key] = `Option ${opt.option_key} text is required.`;
      }
      if (contentMode === "image") {
        if (!opt.option_image_url) errs[key] = `Option ${opt.option_key} image is required.`;
      }
      if (contentMode === "mixed") {
        if (!opt.option_text.trim() && !opt.option_image_url) {
          errs[key] = `Option ${opt.option_key} requires text or image.`;
        }
      }
    });

    const hasCorrect = options.some(o => o.is_correct);
    if (!hasCorrect) errs.correctAnswer = "One correct answer must be selected.";

    return errs;
  };

  const errors = getErrorsMap();
  const hasErrors = Object.keys(errors).length > 0;
  const validationErrorText = (hasAttemptedSubmit && hasErrors) ? "Please resolve all fields marked in red." : null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    if (hasErrors) {
      toast.error("Validation failed. Please resolve all required fields.");
      return;
    }

    // Package serialized statement JSON
    const serializedStatement = JSON.stringify({
      text: (contentMode === "text" || contentMode === "mixed") ? questionText.trim() : "",
      image: (contentMode === "image" || contentMode === "mixed") ? questionImage || "" : ""
    });

    // Package serialized explanation JSON
    const serializedExplanation = JSON.stringify({
      text: (contentMode === "text" || contentMode === "mixed") ? explanationText.trim() : "",
      image: (contentMode === "image" || contentMode === "mixed") ? explanationImage || "" : ""
    });

    // Collect uploaded media IDs for atomic association
    const mediaIds: string[] = [];
    if (questionImageMediaId) mediaIds.push(questionImageMediaId);
    if (explanationImageMediaId) mediaIds.push(explanationImageMediaId);
    options.forEach(opt => {
      if (opt.media_id) mediaIds.push(opt.media_id);
    });

    const payload = {
      question_type: "single_choice" as QuestionType,
      session_type: sessionType,
      mock_id: sessionType === "mock" ? (mockId || undefined) : undefined,
      statement: serializedStatement,
      explanation: serializedExplanation,
      language_id: languageId,
      difficulty_id: difficultyId,
      marks,
      negative_marks: negativeMarks,
      options: options.map(opt => ({
        option_key: opt.option_key,
        option_text: (contentMode === "text" || contentMode === "mixed") ? opt.option_text.trim() : "",
        option_image_url: (contentMode === "image" || contentMode === "mixed") ? opt.option_image_url : null,
        media_id: opt.media_id || null,
        is_correct: opt.is_correct,
        sort_order: opt.sort_order
      })),
      media_ids: mediaIds,
      subject_id: audience === "student" ? subjectId : examSubjectId,
      topic_id: null,
      exam_id: audience === "aspirant" ? examCategoryId : null,
      class_id: audience === "student" ? classId : null
    };

    await onSubmit(payload);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-md transition-opacity duration-200"
      />

      {/* Main Workspace Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 15 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="relative w-[95vw] max-w-[1400px] h-[90vh] max-h-[920px] bg-[#0c1322] border border-white/[0.08] rounded-2xl flex flex-col shadow-[0_32px_64px_rgba(0,0,0,0.6)] z-10 overflow-hidden text-slate-100"
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/15 border border-indigo-500/25 rounded-xl text-indigo-400">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                {mode === "create" ? "Add New Question" : "Edit Question"}
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 capitalize">
                  {sessionType} Session
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Configure parameters first, then author statement, answer options, and explanation.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-400 hover:text-white transition-all cursor-pointer"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Rejection Alert in Edit Mode */}
        {mode === "edit" && question?.status === "rejected" && question?.rejection_reason && (
          <div className="px-6 py-2.5 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between gap-3 text-rose-200 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 shrink-0">
                Revision Feedback
              </span>
              <p className="text-xs font-medium truncate">
                "{question.rejection_reason}"
              </p>
            </div>
            <span className="text-[10px] text-rose-400/80 shrink-0 hidden sm:inline">
              Saving changes will automatically resubmit for admin approval.
            </span>
          </div>
        )}

        {/* Body — Left parameters panel, Right content workspace */}
        <div className="flex-1 min-h-0 overflow-hidden relative">
          <div className="h-full grid grid-cols-1 lg:grid-cols-[300px_1fr]">

            {/* Left sidebar: Question Parameters */}
            <div className="lg:border-r border-white/[0.08] overflow-y-auto bg-white/[0.01]" style={{ scrollbarWidth: "none" }}>
              <QuestionParametersPanel
                sessionType={sessionType}
                setSessionType={setSessionType}
                languageId={languageId}
                setLanguageId={setLanguageId}
                difficultyId={difficultyId}
                setDifficultyId={setDifficultyId}
                mockId={mockId}
                setMockId={setMockId}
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
                metadata={metadata}
                errors={errors}
                hasAttemptedSubmit={hasAttemptedSubmit}
                marks={marks}
                setMarks={setMarks}
                negativeMarks={negativeMarks}
                setNegativeMarks={setNegativeMarks}
                isCollapsed={isParamsCollapsed}
                setIsCollapsed={setIsParamsCollapsed}
              />
            </div>

            {/* Right workspace: Question Content Editor */}
            <div className="overflow-y-auto bg-white/[0.005]" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
              <QuestionContentWorkspace
                contentMode={contentMode}
                setContentMode={handleModeSwitchRequest}
                questionText={questionText}
                setQuestionText={setQuestionText}
                questionImage={questionImage}
                setQuestionImage={handleQuestionImageChange}
                options={options}
                handleOptionTextChange={handleOptionTextChange}
                handleOptionImageChange={handleOptionImageChange}
                handleCorrectOptionSelect={handleCorrectOptionSelect}
                explanationText={explanationText}
                setExplanationText={setExplanationText}
                explanationImage={explanationImage}
                setExplanationImage={handleExplanationImageChange}
                errors={errors}
                hasAttemptedSubmit={hasAttemptedSubmit}
                onClose={onClose}
                onSubmit={handleFormSubmit}
                onCancel={onClose}
                isSubmitting={isSubmitting}
                mode={mode}
                validationMessage={validationErrorText}
                showCloseButton={false}
              />
            </div>

          </div>

          {/* Mode switch confirmation modal */}
          <AnimatePresence>
            {pendingModeChange && (
              <div className="absolute inset-0 bg-black/75 backdrop-blur-sm z-40 flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="w-full max-w-md bg-[#0f172a] border border-white/[0.1] p-6 rounded-2xl shadow-2xl space-y-4 text-white"
                >
                  <div className="flex items-center gap-3 select-none">
                    <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                      <ArrowLeftRight className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <h4 className="text-sm font-bold text-white">Switch Content Format?</h4>
                      <p className="text-[11px] text-slate-400">Content visibility notice</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Switching between Text Only, Image Only, and Text + Image may hide content previously entered in other fields. Your text and images remain in draft state.
                  </p>
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setPendingModeChange(null)}
                      className="px-4 py-2 bg-white/[0.06] hover:bg-white/[0.1] rounded-xl text-xs font-bold text-slate-300 transition-colors cursor-pointer border border-white/[0.08]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={confirmModeSwitch}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-500/20 transition-all cursor-pointer"
                    >
                      Switch Format
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>

      </motion.div>
    </div>
  );
}
