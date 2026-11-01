"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeftRight } from "lucide-react";
import { Question, QuestionType } from "@/types/question";
import toast from "react-hot-toast";

// Sub-components
import QuestionParametersPanel from "./question-creator/QuestionParametersPanel";
import QuestionContentWorkspace from "./question-creator/QuestionContentWorkspace";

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
    examCategories: Array<{ id: string; name: string; code: string; exam_id: string }>;
    subjects: Array<{ id: string; name: string; code: string }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
  };
}

type ContentMode = "text" | "image" | "mixed";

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
  const [languageId, setLanguageId] = useState("");
  const [audience, setAudience] = useState<"student" | "aspirant">("student");
  
  // Student Flow
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  
  // Aspirant Flow
  const [examCategoryId, setExamCategoryId] = useState("");
  const [examSubjectId, setExamSubjectId] = useState("");

  // Content Mode
  const [contentMode, setContentMode] = useState<ContentMode>("text");
  const [pendingModeChange, setPendingModeChange] = useState<ContentMode | null>(null);

  // Statement inputs
  const [questionText, setQuestionText] = useState("");
  const [questionImage, setQuestionImage] = useState<string | null>(null);

  // Options inputs
  const [options, setOptions] = useState<Array<{
    option_key: string;
    option_text: string;
    option_image_url?: string | null;
    is_correct: boolean;
    sort_order: number;
  }>>([
    { option_key: "A", option_text: "", option_image_url: null, is_correct: false, sort_order: 1 },
    { option_key: "B", option_text: "", option_image_url: null, is_correct: false, sort_order: 2 },
    { option_key: "C", option_text: "", option_image_url: null, is_correct: false, sort_order: 3 },
    { option_key: "D", option_text: "", option_image_url: null, is_correct: false, sort_order: 4 }
  ]);

  // Explanation inputs
  const [explanationText, setExplanationText] = useState("");
  const [explanationImage, setExplanationImage] = useState<string | null>(null);

  // Marks configuration
  const [marks, setMarks] = useState(1.00);
  const [negativeMarks, setNegativeMarks] = useState(0.25);

  // Validation submission tracker
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // --- Reset/Prepopulate State logic ---
  useEffect(() => {
    setHasAttemptedSubmit(false); // Reset submit state on open/change
    if (mode === "edit" && question) {
      setLanguageId(question.language_id);
      
      // Determine if student or aspirant question
      if (question.exam_id) {
        setAudience("aspirant");
        setExamCategoryId(question.exam_id);
        setExamSubjectId(question.subject_id || "");
        setClassId("");
        setSubjectId("");
      } else {
        setAudience("student");
        setClassId((question as any).class_id || "");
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
            is_correct: existing?.is_correct || false,
            sort_order: idx + 1
          };
        });
        setOptions(mapped);
      }

      // Read Marks
      setMarks(question.marks);
      setNegativeMarks(question.negative_marks);

    } else {
      // Defaults for create mode
      setLanguageId("");
      setAudience("student");
      setClassId("");
      setSubjectId("");
      setExamCategoryId("");
      setExamSubjectId("");
      setContentMode("text");
      setQuestionText("");
      setQuestionImage(null);
      setExplanationText("");
      setExplanationImage(null);
      setOptions([
        { option_key: "A", option_text: "", option_image_url: null, is_correct: false, sort_order: 1 },
        { option_key: "B", option_text: "", option_image_url: null, is_correct: false, sort_order: 2 },
        { option_key: "C", option_text: "", option_image_url: null, is_correct: false, sort_order: 3 },
        { option_key: "D", option_text: "", option_image_url: null, is_correct: false, sort_order: 4 }
      ]);
      setMarks(1.00);
      setNegativeMarks(0.25);
    }
  }, [mode, question, isOpen]);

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

  // --- Handlers ---
  const handleOptionTextChange = (key: string, text: string) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_text: text } : o));
  };

  const handleOptionImageChange = (key: string, base64: string | null) => {
    setOptions(prev => prev.map(o => o.option_key === key ? { ...o, option_image_url: base64 } : o));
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

    // Check if switching from text/mixed to image (which hides text input content)
    const hasTextContent = questionText.trim() !== "" || options.some(o => o.option_text.trim() !== "");
    // Check if switching from image/mixed to text (which hides uploaded images)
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

  // --- Construct Validation Error Maps dynamically ---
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

    if (contentMode === "text" || contentMode === "mixed") {
      if (!questionText.trim()) errs.questionText = "Question text statement is required.";
    }
    if (contentMode === "image" || contentMode === "mixed") {
      if (!questionImage) errs.questionImage = "Question image upload is required.";
    }

    options.forEach(opt => {
      const key = `option_${opt.option_key}`;
      if (contentMode === "text" || contentMode === "mixed") {
        if (!opt.option_text.trim()) errs[key] = `Option ${opt.option_key} text is required.`;
      }
      if (contentMode === "image" || contentMode === "mixed") {
        if (!opt.option_image_url) errs[key] = `Option ${opt.option_key} image is required.`;
      }
    });

    const hasCorrect = options.some(o => o.is_correct);
    if (!hasCorrect) errs.correctAnswer = "Correct answer selection is required.";

    return errs;
  };

  const errors = getErrorsMap();
  const hasErrors = Object.keys(errors).length > 0;
  const validationErrorText = (hasAttemptedSubmit && hasErrors) ? "Please resolve all fields marked in red." : null;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    if (hasErrors) {
      toast.error("Validation failed. Please fill all required fields.");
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

    const payload = {
      question_type: "single_choice" as QuestionType,
      statement: serializedStatement,
      explanation: serializedExplanation,
      language_id: languageId,
      difficulty_id: metadata.difficulties[1]?.id || "", // default to Medium Difficulty UUID
      marks,
      negative_marks: negativeMarks,
      options: options.map(opt => ({
        option_key: opt.option_key,
        option_text: (contentMode === "text" || contentMode === "mixed") ? opt.option_text.trim() : "",
        option_image_url: (contentMode === "image" || contentMode === "mixed") ? opt.option_image_url : null,
        is_correct: opt.is_correct,
        sort_order: opt.sort_order
      })),
      subject_id: audience === "student" ? subjectId : examSubjectId,
      topic_id: null,
      exam_id: audience === "aspirant" ? examCategoryId : null,
      class_id: audience === "student" ? classId : null
    };

    await onSubmit(payload);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-text">
      {/* Backdrop with spring blur fade */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-955/70 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Main Workspace Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 15 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="relative w-[90vw] max-w-[1400px] h-[90vh] max-h-[90vh] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden"
      >
        {/* Single scrollable body — two columns, each scroll independently */}
        <div className="flex-1 min-h-0 overflow-hidden relative">
          <div className="h-full grid grid-cols-1 lg:grid-cols-[260px_1fr]">

            {/* Left sidebar */}
            <div className="lg:border-r border-slate-100 dark:border-slate-800 overflow-y-auto" style={{ scrollbarWidth: "none" }}>
              <QuestionParametersPanel
                languageId={languageId}
                setLanguageId={setLanguageId}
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
              />
            </div>

            {/* Right workspace */}
            <div className="overflow-y-auto bg-slate-50/30 dark:bg-slate-950/30" style={{ scrollbarWidth: "thin", scrollbarColor: "rgb(148 163 184 / 0.3) transparent" }}>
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
                onClose={onClose}
                onSubmit={handleFormSubmit}
                onCancel={onClose}
                isSubmitting={isSubmitting}
                mode={mode}
                validationMessage={validationErrorText}
              />
            </div>

          </div>

          {/* Mode-switch confirmation overlay */}
          <AnimatePresence>
            {pendingModeChange && (
              <div className="absolute inset-0 bg-slate-950/40 dark:bg-slate-950/60 backdrop-blur-sm z-40 flex items-center justify-center p-4">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="w-full max-w-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-xl space-y-4"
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

      </motion.div>
    </div>
  );
}
