"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { 
  ArrowLeftRight, 
  X, 
  Sparkles, 
  Pencil, 
  Layers, 
  UploadCloud, 
  Plus, 
  Trash2, 
  Copy, 
  ChevronDown, 
  ChevronUp, 
  CheckCircle2, 
  AlertCircle, 
  Check, 
  Loader2, 
  Lightbulb,
  FileText,
  Eye,
  Sliders,
  ImageIcon,
  ChevronLeft,
  Bold,
  Italic,
  Underline,
  Superscript,
  Subscript,
  List,
  ListOrdered,
  Link,
  Maximize2
} from "lucide-react";
import { Question, QuestionType } from "@/types/question";
import toast from "react-hot-toast";
import { bulkCreateQuestions } from "@/lib/actions/question";

// Sub-components
import QuestionParametersPanel from "./question-creator/QuestionParametersPanel";
import QuestionContentWorkspace, { ContentMode, ImageUploader } from "./question-creator/QuestionContentWorkspace";
import BulkQuestionUploadModal from "./BulkQuestionUploadModal";
import BulkQuestionNavigator from "./question-creator/BulkQuestionNavigator";
import BulkQuestionPreview from "./question-creator/BulkQuestionPreview";
import RichTextToolbar from "./question-creator/RichTextToolbar";
import InStudioBulkUploadWorkspace from "./question-creator/InStudioBulkUploadWorkspace";
import { 
  BulkDraftQuestion, 
  getBulkQuestionDetailedStatus, 
  ContentFormat,
  CONTENT_FORMAT_OPTIONS 
} from "./question-creator/bulk-types";

export type WorkflowMode = "single" | "bulk" | "import";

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
  onOpenBulkUpload?: () => void;
  onBulkCreateSuccess?: () => void;
  role?: "admin" | "expert";
  initialWorkflowMode?: WorkflowMode;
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
  metadata,
  onOpenBulkUpload,
  onBulkCreateSuccess,
  role = "admin",
  initialWorkflowMode = "single"
}: QuestionModalProps) {
  // --- WORKFLOW MODE ---
  const [workflowMode, setWorkflowMode] = useState<WorkflowMode>(initialWorkflowMode);

  // --- COMMON PARAMETERS STATE ---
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

  // Collapsible Parameters Panel state
  const [isParamsCollapsed, setIsParamsCollapsed] = useState(false);

  // --- SINGLE ENTRY WORKSPACE STATE ---
  const [contentMode, setContentMode] = useState<ContentMode>("text");
  const [pendingModeChange, setPendingModeChange] = useState<ContentMode | null>(null);

  // Statement inputs
  const [questionText, setQuestionText] = useState("");
  const [questionImage, setQuestionImage] = useState<string | null>(null);
  const [questionImageMediaId, setQuestionImageMediaId] = useState<string | null>(null);

  // Options inputs for Single Entry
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

  // --- MULTI-QUESTION BULK ENTRY STATE ---
  const [bulkViewMode, setBulkViewMode] = useState<"editor" | "preview">("editor");
  const [activeBulkIndex, setActiveBulkIndex] = useState<number>(0);
  const [bulkQuestions, setBulkQuestions] = useState<BulkDraftQuestion[]>([
    {
      id: "q_1",
      content_format: "text",
      statement: "",
      image_url: null,
      image_media_id: null,
      options: [
        { option_key: "A", option_text: "", option_image_url: null, media_id: null },
        { option_key: "B", option_text: "", option_image_url: null, media_id: null },
        { option_key: "C", option_text: "", option_image_url: null, media_id: null },
        { option_key: "D", option_text: "", option_image_url: null, media_id: null },
      ],
      correct_option: "",
      explanation: "",
      isExpanded: true
    },
    {
      id: "q_2",
      content_format: "text",
      statement: "",
      image_url: null,
      image_media_id: null,
      options: [
        { option_key: "A", option_text: "", option_image_url: null, media_id: null },
        { option_key: "B", option_text: "", option_image_url: null, media_id: null },
        { option_key: "C", option_text: "", option_image_url: null, media_id: null },
        { option_key: "D", option_text: "", option_image_url: null, media_id: null },
      ],
      correct_option: "",
      explanation: "",
      isExpanded: false
    }
  ]);
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [bulkAttemptedSubmit, setBulkAttemptedSubmit] = useState(false);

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
    setBulkAttemptedSubmit(false);
    setIsParamsCollapsed(false);
    setBulkViewMode("editor");
    setActiveBulkIndex(0);

    if (mode === "edit" && question) {
      setWorkflowMode("single");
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
      setWorkflowMode(initialWorkflowMode || "single");
      setSessionType("quiz");
      setMockId("");
      setLanguageId(metadata.languages[0]?.id || "");
      setDifficultyId(metadata.difficulties[1]?.id || metadata.difficulties[0]?.id || "");
      setAudience("student");
      setClassId(metadata.classes[0]?.id || "");
      setSubjectId(metadata.subjects[0]?.id || "");
      setExamCategoryId("");
      setExamSubjectId(metadata.subjects[0]?.id || "");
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

      // Reset bulk draft questions
      setBulkQuestions([
        {
          id: `q_${Date.now()}_1`,
          content_format: "text",
          statement: "",
          image_url: null,
          image_media_id: null,
          options: [
            { option_key: "A", option_text: "", option_image_url: null, media_id: null },
            { option_key: "B", option_text: "", option_image_url: null, media_id: null },
            { option_key: "C", option_text: "", option_image_url: null, media_id: null },
            { option_key: "D", option_text: "", option_image_url: null, media_id: null },
          ],
          correct_option: "",
          explanation: "",
          isExpanded: true
        },
        {
          id: `q_${Date.now()}_2`,
          content_format: "text",
          statement: "",
          image_url: null,
          image_media_id: null,
          options: [
            { option_key: "A", option_text: "", option_image_url: null, media_id: null },
            { option_key: "B", option_text: "", option_image_url: null, media_id: null },
            { option_key: "C", option_text: "", option_image_url: null, media_id: null },
            { option_key: "D", option_text: "", option_image_url: null, media_id: null },
          ],
          correct_option: "",
          explanation: "",
          isExpanded: false
        }
      ]);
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

  // Option Handlers for Single Entry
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

  // Warning check when switching Content Mode in Single Entry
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

  // Construct Validation Error Map for Single Entry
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

  // Single Question Submit Handler
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    if (hasErrors) {
      toast.error("Validation failed. Please resolve all required fields.");
      return;
    }

    const serializedStatement = JSON.stringify({
      text: (contentMode === "text" || contentMode === "mixed") ? questionText.trim() : "",
      image: (contentMode === "image" || contentMode === "mixed") ? questionImage || "" : ""
    });

    const serializedExplanation = JSON.stringify({
      text: (contentMode === "text" || contentMode === "mixed") ? explanationText.trim() : "",
      image: (contentMode === "image" || contentMode === "mixed") ? explanationImage || "" : ""
    });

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

  // --- BULK ENTRY HANDLERS & CONTENT FORMAT ---
  const handleAddBulkQuestion = () => {
    const newIdx = bulkQuestions.length;
    const newQ: BulkDraftQuestion = {
      id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      content_format: "text",
      statement: "",
      image_url: null,
      image_media_id: null,
      options: [
        { option_key: "A", option_text: "", option_image_url: null, media_id: null },
        { option_key: "B", option_text: "", option_image_url: null, media_id: null },
        { option_key: "C", option_text: "", option_image_url: null, media_id: null },
        { option_key: "D", option_text: "", option_image_url: null, media_id: null },
      ],
      correct_option: "",
      explanation: "",
      isExpanded: true
    };
    setBulkQuestions(prev => [...prev, newQ]);
    setActiveBulkIndex(newIdx);

    // Scroll to the new card
    setTimeout(() => {
      document.getElementById(`bulk-card-${newQ.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 100);
  };

  const handleDuplicateBulkQuestion = (index: number) => {
    const source = bulkQuestions[index];
    const duplicated: BulkDraftQuestion = {
      id: `q_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      content_format: source.content_format || "text",
      statement: source.statement,
      image_url: source.image_url ?? null,
      image_media_id: source.image_media_id ?? null,
      options: source.options.map(o => ({ ...o })),
      correct_option: source.correct_option,
      explanation: source.explanation,
      isExpanded: true
    };
    setBulkQuestions(prev => [
      ...prev.slice(0, index + 1),
      duplicated,
      ...prev.slice(index + 1)
    ]);
    setActiveBulkIndex(index + 1);
    toast.success(`Duplicated Question #${index + 1}`);
  };

  const handleDeleteBulkQuestion = (index: number) => {
    if (bulkQuestions.length <= 1) {
      toast.error("At least one question is required in bulk entry.");
      return;
    }
    setBulkQuestions(prev => prev.filter((_, idx) => idx !== index));
    setActiveBulkIndex(prev => Math.min(prev, bulkQuestions.length - 2));
  };

  const handleToggleExpandBulkQuestion = (index: number) => {
    setBulkQuestions(prev => prev.map((q, idx) => idx === index ? { ...q, isExpanded: !q.isExpanded } : q));
    setActiveBulkIndex(index);
  };

  const handleSelectNavigatorQuestion = (index: number) => {
    setActiveBulkIndex(index);
    setBulkQuestions(prev => prev.map((q, idx) => idx === index ? { ...q, isExpanded: true } : q));
    const targetQ = bulkQuestions[index];
    if (targetQ) {
      document.getElementById(`bulk-card-${targetQ.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const handleUpdateBulkContentFormat = (index: number, format: ContentFormat) => {
    setBulkQuestions(prev => prev.map((q, idx) => {
      if (idx !== index) return q;
      return {
        ...q,
        content_format: format
      };
    }));
  };

  const handleUpdateBulkImage = (index: number, url: string | null, mediaId?: string | null) => {
    setBulkQuestions(prev => prev.map((q, idx) => {
      if (idx !== index) return q;
      return {
        ...q,
        image_url: url,
        image_media_id: mediaId || null
      };
    }));
  };

  const handleUpdateBulkStatement = (index: number, text: string) => {
    setBulkQuestions(prev => prev.map((q, idx) => idx === index ? { ...q, statement: text } : q));
  };

  const handleUpdateBulkOptionText = (qIndex: number, optKey: string, text: string) => {
    setBulkQuestions(prev => prev.map((q, idx) => {
      if (idx !== qIndex) return q;
      return {
        ...q,
        options: q.options.map(o => o.option_key === optKey ? { ...o, option_text: text } : o)
      };
    }));
  };

  const handleUpdateBulkOptionImage = (qIndex: number, optKey: string, url: string | null, mediaId?: string | null) => {
    setBulkQuestions(prev => prev.map((q, idx) => {
      if (idx !== qIndex) return q;
      return {
        ...q,
        options: q.options.map(o => o.option_key === optKey ? { ...o, option_image_url: url, media_id: mediaId || null } : o)
      };
    }));
  };

  const handleSelectBulkCorrectOption = (qIndex: number, optKey: string) => {
    setBulkQuestions(prev => prev.map((q, idx) => {
      if (idx !== qIndex) return q;
      return {
        ...q,
        correct_option: optKey
      };
    }));
  };

  const handleUpdateBulkExplanation = (index: number, text: string) => {
    setBulkQuestions(prev => prev.map((q, idx) => idx === index ? { ...q, explanation: text } : q));
  };

  // Bulk Submit to Real Backend API
  const handleBulkSubmit = async () => {
    setBulkAttemptedSubmit(true);

    // 1. Validate Common Parameters
    if (!languageId || !difficultyId || (audience === "student" ? (!classId || !subjectId) : (!examCategoryId || !examSubjectId))) {
      toast.error("Please configure all required assessment parameters in the left panel.");
      setIsParamsCollapsed(false);
      return;
    }

    // 2. Validate all Bulk Questions
    let firstInvalidIndex = -1;
    for (let i = 0; i < bulkQuestions.length; i++) {
      const status = getBulkQuestionDetailedStatus(bulkQuestions[i]);
      if (!status.isReady) {
        firstInvalidIndex = i;
        break;
      }
    }

    if (firstInvalidIndex !== -1) {
      const invalidStatus = getBulkQuestionDetailedStatus(bulkQuestions[firstInvalidIndex]);
      toast.error(`Question #${firstInvalidIndex + 1} is incomplete: ${invalidStatus.statusLabel}`);
      setBulkViewMode("editor");
      setBulkQuestions(prev => prev.map((q, idx) => idx === firstInvalidIndex ? { ...q, isExpanded: true } : q));
      setActiveBulkIndex(firstInvalidIndex);
      setTimeout(() => {
        document.getElementById(`bulk-card-${bulkQuestions[firstInvalidIndex].id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
      return;
    }

    // 3. Construct Payload for Backend
    const targetSubjectId = audience === "student" ? subjectId : examSubjectId;
    const payloadQuestions = bulkQuestions.map((q) => {
      const format = q.content_format || "text";

      let serializedStatement: string;
      if (format === "image") {
        serializedStatement = JSON.stringify({
          text: "",
          image: q.image_url || ""
        });
      } else if (format === "mixed") {
        serializedStatement = JSON.stringify({
          text: q.statement.trim(),
          image: q.image_url || ""
        });
      } else {
        serializedStatement = q.statement.trim();
      }

      const mediaIds: string[] = [];
      if (q.image_media_id) {
        mediaIds.push(q.image_media_id);
      }
      q.options.forEach(opt => {
        if (opt.media_id) mediaIds.push(opt.media_id);
      });

      const mappedOptions = q.options.slice(0, 4).map((o) => ({
        option_key: o.option_key,
        option_text: o.option_text ? o.option_text.trim() : "",
        option_image_url: o.option_image_url || null,
        media_id: o.media_id || null,
        is_correct: o.option_key === q.correct_option
      }));

      return {
        question_type: "single_choice" as QuestionType,
        session_type: sessionType,
        mock_id: sessionType === "mock" ? (mockId || undefined) : undefined,
        statement: serializedStatement,
        image_url: q.image_url || undefined,
        media_ids: mediaIds.length > 0 ? mediaIds : undefined,
        explanation: q.explanation.trim() || undefined,
        language_id: languageId,
        difficulty_id: difficultyId,
        marks,
        negative_marks: negativeMarks,
        subject_id: targetSubjectId,
        class_id: audience === "student" ? classId : null,
        exam_id: audience === "aspirant" ? examCategoryId : null,
        options: mappedOptions
      };
    });

    setIsBulkSubmitting(true);
    try {
      const res = await bulkCreateQuestions({
        questions: payloadQuestions,
        autoApprove: false,
        source: "bulk_entry"
      });

      if (!res.success) {
        toast.error(res.error || "Failed to create questions in bulk.");
        return;
      }

      const importedCount = res.imported ?? payloadQuestions.length;
      toast.success(`Successfully created ${importedCount} question${importedCount === 1 ? "" : "s"}!`);
      
      if (onBulkCreateSuccess) {
        onBulkCreateSuccess();
      }
      onClose();
    } catch (err: any) {
      console.error("[QuestionModal] Bulk create error:", err);
      toast.error(err.message || "Failed to submit questions.");
    } finally {
      setIsBulkSubmitting(false);
    }
  };

  // Import File Workflow trigger (In-Studio)
  const handleTriggerImportFile = () => {
    setWorkflowMode("import");
  };

  if (!isOpen) return null;

  // Compute bulk summary metrics
  const bulkTotal = bulkQuestions.length;
  const bulkReadyCount = bulkQuestions.filter(q => getBulkQuestionDetailedStatus(q).isReady).length;
  const bulkIncompleteCount = bulkTotal - bulkReadyCount;

  // Lookups for common parameter badges
  const currentLangName = metadata.languages.find(l => l.id === languageId)?.name || "English";
  const currentDiffName = metadata.difficulties.find(d => d.id === difficultyId)?.name || "Medium";
  const currentSubName = metadata.subjects.find(s => s.id === (audience === "student" ? subjectId : examSubjectId))?.name || "Subject";
  const currentClassName = metadata.classes.find(c => c.id === classId)?.name;
  const currentExamCatName = metadata.examCategories.find(c => c.id === examCategoryId)?.name;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-md transition-opacity duration-200"
      />

      {/* Main Workspace Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 15 }}
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
        className="relative w-full max-w-full sm:w-[96vw] sm:max-w-[1440px] h-full sm:h-[92vh] sm:max-h-[960px] bg-[#0a0f1d] border-0 sm:border border-white/[0.08] rounded-none sm:rounded-2xl flex flex-col shadow-[0_32px_64px_rgba(0,0,0,0.7)] z-10 overflow-hidden text-slate-100"
      >
        {/* ── MOBILE VIEW (md:hidden) — Screen 3: Create Question (Single) ── */}
        {workflowMode === "single" && (
          <div className="flex md:hidden flex-col h-full overflow-hidden bg-[#0a0f1d] text-white">
            {/* Header: < Back button + Title */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.08] bg-[#0d1527] shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h3 className="text-base font-bold text-white tracking-tight">
                {mode === "create" ? "Create Question (Single)" : "Edit Question (Single)"}
              </h3>
            </div>

            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Question Type */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Question Type <span className="text-purple-400">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "mcq", label: "MCQ" },
                    { id: "quiz", label: "Quiz" },
                    { id: "text", label: "Text" }
                  ].map((t) => {
                    const isSelected = (t.id === "mcq" && sessionType === "quiz") ||
                                       (t.id === "quiz" && sessionType === "mock") ||
                                       (t.id === "text" && contentMode === "text");
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          if (t.id === "mcq") {
                            setSessionType("quiz");
                          } else if (t.id === "quiz") {
                            setSessionType("mock");
                          } else {
                            setContentMode("text");
                          }
                        }}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          isSelected
                            ? "bg-purple-950/40 border-purple-500 text-white shadow-sm"
                            : "bg-[#131c31] border-slate-700/60 text-slate-400 hover:text-white"
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected ? "border-purple-400" : "border-slate-500"
                        }`}>
                          {isSelected && <div className="w-2 h-2 rounded-full bg-purple-400" />}
                        </div>
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Subject <span className="text-purple-400">*</span>
                </label>
                <select
                  value={audience === "student" ? subjectId : examSubjectId}
                  onChange={(e) => {
                    if (audience === "student") setSubjectId(e.target.value);
                    else setExamSubjectId(e.target.value);
                  }}
                  className="w-full h-11 px-3.5 bg-[#131c31] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                >
                  <option value="">Select Subject</option>
                  {metadata.subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Class / Level & Difficulty */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Class / Level <span className="text-purple-400">*</span>
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full h-11 px-3 bg-[#131c31] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                  >
                    <option value="">Select Class</option>
                    {metadata.classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Difficulty <span className="text-purple-400">*</span>
                  </label>
                  <select
                    value={difficultyId}
                    onChange={(e) => setDifficultyId(e.target.value)}
                    className="w-full h-11 px-3 bg-[#131c31] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                  >
                    <option value="">Select Difficulty</option>
                    {metadata.difficulties.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name.toLowerCase().includes("easy") ? "🟢 Easy" : d.name.toLowerCase().includes("hard") ? "🔴 Hard" : "🟡 Medium"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Language */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Question Language <span className="text-purple-400">*</span>
                </label>
                <select
                  value={languageId}
                  onChange={(e) => setLanguageId(e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#131c31] border border-slate-700/60 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 cursor-pointer"
                >
                  <option value="">Select Language</option>
                  {metadata.languages.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </div>

              {/* Question Statement */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Question <span className="text-purple-400">*</span>
                </label>
                <div className="border border-slate-700/60 bg-[#131c31] rounded-2xl overflow-hidden focus-within:border-purple-500 transition-colors">
                  <div className="flex items-center gap-1 p-2 border-b border-slate-700/60 bg-[#16213a] overflow-x-auto text-slate-300">
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded font-bold text-xs">B</button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded italic text-xs">I</button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded underline text-xs">U</button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs font-mono">x²</button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs font-mono">x₂</button>
                    <div className="w-[1px] h-4 bg-slate-700 mx-1" />
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs"><List className="w-3.5 h-3.5" /></button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs"><ListOrdered className="w-3.5 h-3.5" /></button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs"><Link className="w-3.5 h-3.5" /></button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs"><ImageIcon className="w-3.5 h-3.5" /></button>
                    <button type="button" className="p-1.5 hover:bg-slate-700 rounded text-xs ml-auto"><Maximize2 className="w-3.5 h-3.5" /></button>
                  </div>
                  <textarea
                    rows={4}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="Enter the question here..."
                    className="w-full p-3 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Options */}
              <div className="space-y-2.5 pt-1">
                <label className="text-xs font-semibold text-slate-300">
                  Options <span className="text-purple-400">*</span>
                </label>
                <div className="space-y-2">
                  {options.map((opt) => (
                    <div
                      key={opt.option_key}
                      onClick={() => handleCorrectOptionSelect(opt.option_key)}
                      className={`flex items-center gap-3 p-2.5 rounded-xl border transition-all cursor-pointer ${
                        opt.is_correct
                          ? "bg-[#181830] border-purple-500/70"
                          : "bg-[#131c31] border-slate-700/60 hover:border-slate-600"
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-purple-900/50 border border-purple-500/40 text-purple-300 font-bold text-xs flex items-center justify-center shrink-0">
                        {opt.option_key}
                      </div>
                      <input
                        type="text"
                        placeholder={`Enter option ${opt.option_key}`}
                        value={opt.option_text}
                        onChange={(e) => {
                          e.stopPropagation();
                          handleOptionTextChange(opt.option_key, e.target.value);
                        }}
                        className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                      />
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        opt.is_correct
                          ? "border-purple-500 bg-purple-600"
                          : "border-slate-600"
                      }`}>
                        {opt.is_correct && <Check className="w-3 h-3 text-white stroke-[3]" />}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Mobile Sticky Footer */}
            <div className="p-3.5 border-t border-white/[0.08] bg-[#0d1527] flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="flex-1 h-11 rounded-xl border border-white/[0.12] bg-[#162032] hover:bg-[#1c2a42] text-slate-300 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleFormSubmit}
                disabled={isSubmitting}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>Save Question</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ── DESKTOP STUDIO VIEW (hidden md:flex) ── */}
        <div className={`h-full ${workflowMode === "single" ? "hidden md:flex flex-col" : "flex flex-col"} flex-1 min-h-0 overflow-hidden`}>

        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-6 py-3.5 border-b border-white/[0.08] bg-white/[0.02] shrink-0 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/15 border border-indigo-500/25 rounded-xl text-indigo-400">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  {mode === "create" ? "Question Authoring Studio" : "Edit Question"}
                </h3>
                {mode === "create" ? (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 capitalize">
                    {sessionType === "mock" ? "Mock Test" : "Quiz"}
                  </span>
                ) : question?.question_code ? (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    {question.question_code}
                  </span>
                ) : null}
              </div>
              <p className="text-[11px] text-slate-400">
                {mode === "create" 
                  ? "Configure taxonomy parameters on the left, then draft or import questions." 
                  : "Modify question parameters, statement, options, or step-by-step explanation."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {/* Top Workflow Mode Selector (Only in Create Mode) */}
            {mode === "create" && (
              <div className="flex items-center p-1 bg-black/40 border border-white/[0.08] rounded-xl">
                <button
                  type="button"
                  onClick={() => setWorkflowMode("single")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    workflowMode === "single"
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25 border border-indigo-400/40"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                  }`}
                >
                  <Pencil size={13} />
                  <span>Single Entry</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkflowMode("bulk")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    workflowMode === "bulk"
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25 border border-indigo-400/40"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                  }`}
                >
                  <Layers size={13} />
                  <span>Bulk Entry</span>
                  {bulkTotal > 0 && (
                    <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-indigo-400/30 text-indigo-200">
                      {bulkTotal}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleTriggerImportFile}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    workflowMode === "import"
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25 border border-indigo-400/40"
                      : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                  }`}
                >
                  <UploadCloud size={13} />
                  <span>Import File</span>
                </button>
              </div>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-400 hover:text-white transition-all cursor-pointer"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>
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

        {/* Body Layout */}
        <div className="flex-1 min-h-0 overflow-hidden relative">
          
          <div className="h-full grid grid-cols-1 lg:grid-cols-[320px_1fr]">

            {/* Left sidebar: Question Parameters Panel */}
            <div className="lg:border-r border-white/[0.08] overflow-y-auto bg-black/20" style={{ scrollbarWidth: "none" }}>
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
                  hasAttemptedSubmit={hasAttemptedSubmit || bulkAttemptedSubmit}
                  marks={marks}
                  setMarks={setMarks}
                  negativeMarks={negativeMarks}
                  setNegativeMarks={setNegativeMarks}
                  isCollapsed={isParamsCollapsed}
                  setIsCollapsed={setIsParamsCollapsed}
                />
              </div>

              {/* Right workspace: Single Entry OR Bulk Entry */}
              {workflowMode === "single" ? (
                /* SINGLE ENTRY WORKSPACE */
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
              ) : workflowMode === "bulk" ? (
                /* MULTI-QUESTION BULK ENTRY WORKSPACE */
                <div className="flex flex-col h-full overflow-hidden bg-white/[0.005]">
                  
                  {/* Bulk Entry Navigator Component */}
                  <BulkQuestionNavigator
                    questions={bulkQuestions}
                    activeQuestionIndex={activeBulkIndex}
                    onSelectQuestion={handleSelectNavigatorQuestion}
                    onAddQuestion={handleAddBulkQuestion}
                    onSwitchToPreview={() => setBulkViewMode("preview")}
                    mode={bulkViewMode}
                  />

                  {/* Sub-header Toolbar: View Mode Toggle & Top Metrics */}
                  <div className="px-6 py-3 border-b border-white/[0.08] bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">
                        {bulkViewMode === "editor" ? "Drafting Mode" : "Preview Mode"}
                      </span>
                      <span className="text-slate-600">•</span>
                      <span className="text-[11px] text-slate-400">
                        {bulkTotal} Questions ({bulkReadyCount} Ready)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* View Mode Toggle: [ Editor ] [ Live Preview ] */}
                      <div className="flex items-center p-0.5 bg-black/40 border border-white/[0.08] rounded-xl">
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("editor")}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            bulkViewMode === "editor"
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <Pencil size={12} />
                          Editor
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("preview")}
                          className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            bulkViewMode === "preview"
                              ? "bg-indigo-600 text-white shadow-sm"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <Eye size={12} />
                          Live Preview
                        </button>
                      </div>

                      {bulkViewMode === "editor" && (
                        <button
                          type="button"
                          onClick={handleAddBulkQuestion}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Plus size={13} />
                          Add Question
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bulk View Mode Content: Editor View vs Preview View */}
                  {bulkViewMode === "preview" ? (
                    <BulkQuestionPreview
                      questions={bulkQuestions}
                      initialIndex={activeBulkIndex}
                      onEditQuestion={(idx) => {
                        setActiveBulkIndex(idx);
                        setBulkQuestions(prev => prev.map((q, i) => i === idx ? { ...q, isExpanded: true } : q));
                        setBulkViewMode("editor");
                        setTimeout(() => {
                          document.getElementById(`bulk-card-${bulkQuestions[idx]?.id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                        }, 100);
                      }}
                      onBackToEditor={() => setBulkViewMode("editor")}
                      commonParameters={{
                        sessionType,
                        languageName: currentLangName,
                        difficultyName: currentDiffName,
                        subjectName: currentSubName,
                        className: currentClassName,
                        examCategoryName: currentExamCatName,
                        marks,
                        negativeMarks
                      }}
                    />
                  ) : (
                    /* Scrollable Question Cards List */
                    <div className="flex-1 overflow-y-auto p-6 space-y-4" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
                      {bulkQuestions.map((q, qIdx) => {
                        const status = getBulkQuestionDetailedStatus(q);
                        const isReady = status.isReady;
                        const isCardActive = activeBulkIndex === qIdx;
                        const format = q.content_format || "text";

                        return (
                          <div
                            key={q.id}
                            id={`bulk-card-${q.id}`}
                            onClick={() => setActiveBulkIndex(qIdx)}
                            className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                              isCardActive
                                ? "ring-2 ring-indigo-500/30 border-indigo-500/50 shadow-lg shadow-indigo-500/5"
                                : ""
                            } ${
                              bulkAttemptedSubmit && !isReady
                                ? "border-rose-500/50 bg-rose-500/[0.02]"
                                : isReady
                                ? "border-white/[0.08] bg-white/[0.02]"
                                : "border-white/[0.06] bg-black/20"
                            }`}
                          >
                            {/* Card Header */}
                            <div 
                              onClick={() => handleToggleExpandBulkQuestion(qIdx)}
                              className="px-5 py-3.5 flex flex-wrap items-center justify-between cursor-pointer hover:bg-white/[0.02] transition-colors select-none gap-2"
                            >
                              <div className="flex items-center gap-3">
                                <span className={`w-7 h-7 rounded-lg font-mono font-bold text-xs flex items-center justify-center border transition-all ${
                                  isCardActive
                                    ? "bg-indigo-600 text-white border-indigo-400"
                                    : "bg-indigo-500/20 text-indigo-300 border-indigo-500/30"
                                }`}>
                                  {qIdx + 1}
                                </span>

                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <h5 className="text-xs font-bold text-white">
                                      Question #{qIdx + 1}
                                    </h5>

                                    {/* Content Format Badge */}
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.1] text-indigo-300 flex items-center gap-1">
                                      {format === "text" && <FileText size={10} />}
                                      {format === "image" && <ImageIcon size={10} />}
                                      {format === "mixed" && <Sparkles size={10} />}
                                      <span>{format === "text" ? "Text Only" : format === "image" ? "Image Only" : "Text + Image"}</span>
                                    </span>
                                  </div>

                                  {(q.statement.trim() || q.image_url) && (
                                    <p className="text-[11px] text-slate-400 truncate max-w-[280px] sm:max-w-[400px]">
                                      {q.statement.trim() || (q.image_url ? "(Diagram Image)" : "")}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
                                {/* Completion badge */}
                                {isReady ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold">
                                    <CheckCircle2 size={12} /> Ready
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[10px] font-bold">
                                    <AlertCircle size={12} /> {status.statusLabel}
                                  </span>
                                )}

                                {/* Duplicate Action */}
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateBulkQuestion(qIdx)}
                                  title="Duplicate this question"
                                  className="p-1.5 rounded-lg hover:bg-white/[0.08] text-slate-400 hover:text-white transition-colors cursor-pointer"
                                >
                                  <Copy size={13} />
                                </button>

                                {/* Delete Action */}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteBulkQuestion(qIdx)}
                                  disabled={bulkQuestions.length <= 1}
                                  title={bulkQuestions.length <= 1 ? "At least one question required" : "Delete question"}
                                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <Trash2 size={13} />
                                </button>

                                {/* Expand/Collapse Chevron */}
                                <button
                                  type="button"
                                  onClick={() => handleToggleExpandBulkQuestion(qIdx)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                                >
                                  {q.isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              </div>
                            </div>

                            {/* Card Body (When Expanded) */}
                            <AnimatePresence>
                              {q.isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.15 }}
                                  className="px-5 pb-5 pt-3 border-t border-white/[0.06] space-y-4"
                                >
                                  {/* ── Content Format Segmented Control (Requirement 1 & 4) ── */}
                                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
                                    <div className="flex items-center gap-2 shrink-0">
                                      <FileText className="w-3.5 h-3.5 text-indigo-400" />
                                      <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">
                                        Content Format
                                      </span>
                                    </div>
                                    <div className="inline-flex items-center p-1 bg-white/[0.04] rounded-xl border border-white/[0.08] flex-wrap gap-1">
                                      {(["text", "image", "mixed"] as const).map(fmt => {
                                        const isSelected = format === fmt;
                                        return (
                                          <button
                                            key={fmt}
                                            type="button"
                                            onClick={() => handleUpdateBulkContentFormat(qIdx, fmt)}
                                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[10.5px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                              isSelected
                                                ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25 border border-indigo-400/30"
                                                : "text-slate-400 hover:text-white hover:bg-white/[0.04]"
                                            }`}
                                          >
                                            {fmt === "text" && <FileText className="w-3 h-3" />}
                                            {fmt === "image" && <ImageIcon className="w-3 h-3" />}
                                            {fmt === "mixed" && <Sparkles className="w-3 h-3" />}
                                            <span>
                                              {fmt === "text" ? "Text Only" : fmt === "image" ? "Image Only" : "Text + Image"}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* ── Dynamic Statement & Image Editor (Requirement 3 & Reference Image 2) ── */}
                                  <div className="space-y-2">
                                    {(format === "text" || format === "mixed") && (
                                      <div className="space-y-0">
                                        <div className="flex items-center justify-between pb-1.5">
                                          <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                            <Pencil size={11} className="text-indigo-400" />
                                            Question Statement <span className="text-rose-400">*</span>
                                          </label>
                                          <span className="text-[9px] text-slate-400 font-mono">
                                            LaTeX ($...$) and Markdown supported
                                          </span>
                                        </div>
                                        <RichTextToolbar
                                          onInsertSyntax={(prefix, suffix = "", defaultText = "") => {
                                            const current = q.statement || "";
                                            handleUpdateBulkStatement(qIdx, current + (current ? " " : "") + `${prefix}${defaultText}${suffix}`);
                                          }}
                                        />
                                        <textarea
                                          value={q.statement}
                                          onChange={(e) => handleUpdateBulkStatement(qIdx, e.target.value)}
                                          placeholder="Type question statement here... e.g. 'Calculate the electric field at distance r...'"
                                          rows={format === "mixed" ? 2 : 3}
                                          className="w-full resize-none px-3.5 py-2.5 bg-[#111928] border border-white/[0.1] rounded-b-xl border-t-0 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-all font-medium leading-relaxed"
                                        />
                                      </div>
                                    )}

                                    {(format === "image" || format === "mixed") && (
                                      <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                            <ImageIcon size={11} className="text-sky-400" />
                                            Question Diagram / Image <span className="text-rose-400">*</span>
                                          </label>
                                          <span className="text-[9px] text-slate-500">
                                            Max 15MB • JPG, PNG, WebP
                                          </span>
                                        </div>
                                        <ImageUploader
                                          imageUrl={q.image_url ?? null}
                                          onUpload={(url, mediaId) => handleUpdateBulkImage(qIdx, url, mediaId)}
                                          onClear={() => handleUpdateBulkImage(qIdx, null, null)}
                                          hint="Upload Question statement diagram or image (Max 15MB)"
                                          compact={format === "mixed"}
                                          context="statement"
                                        />
                                      </div>
                                    )}
                                  </div>

                                  {/* ── Answer Options (4 Options Single Choice MCQ) ── */}
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <label className="text-[10px] font-black text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                        <CheckCircle2 size={11} className="text-indigo-400" />
                                        Answer Options (Select 1 Correct)
                                        <span className="text-rose-400">*</span>
                                      </label>

                                      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400">
                                        <span>Correct:</span>
                                        {q.options.slice(0, 4).map(opt => {
                                          const isCorrect = q.correct_option === opt.option_key;
                                          return (
                                            <button
                                              key={opt.option_key}
                                              type="button"
                                              onClick={() => handleSelectBulkCorrectOption(qIdx, opt.option_key)}
                                              className={`w-5 h-5 rounded-md font-mono font-bold text-[10px] flex items-center justify-center transition-all cursor-pointer ${
                                                isCorrect
                                                  ? "bg-emerald-500 text-white shadow-sm shadow-emerald-500/30"
                                                  : "bg-white/[0.05] text-slate-400 hover:text-white hover:bg-white/[0.1]"
                                              }`}
                                            >
                                              {opt.option_key}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {/* Options Inputs Grid */}
                                    <div className="grid gap-2.5 grid-cols-1 md:grid-cols-2">
                                      {q.options.slice(0, 4).map((opt) => {
                                        const isCorrect = q.correct_option === opt.option_key;

                                        return (
                                          <div
                                            key={opt.option_key}
                                            onClick={() => handleSelectBulkCorrectOption(qIdx, opt.option_key)}
                                            className={`flex items-start gap-2.5 p-3 rounded-2xl border transition-all cursor-pointer ${
                                              isCorrect
                                                ? "border-emerald-500/60 bg-emerald-500/[0.08] ring-1 ring-emerald-500/30"
                                                : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.15]"
                                            }`}
                                          >
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleSelectBulkCorrectOption(qIdx, opt.option_key);
                                              }}
                                              title={isCorrect ? "Correct answer selected" : "Click to select as correct"}
                                              className={`w-7 h-7 rounded-xl text-xs font-black font-mono flex items-center justify-center shrink-0 border select-none transition-all mt-0.5 ${
                                                isCorrect
                                                  ? "bg-emerald-500 text-white border-emerald-400 shadow-sm"
                                                  : "bg-white/[0.08] text-slate-300 border-white/[0.1]"
                                              }`}
                                            >
                                              {opt.option_key}
                                            </button>

                                            <div className="flex-1 min-w-0 space-y-2" onClick={e => e.stopPropagation()}>
                                              {(format === "text" || format === "mixed") && (
                                                <input
                                                  type="text"
                                                  value={opt.option_text}
                                                  onChange={(e) => handleUpdateBulkOptionText(qIdx, opt.option_key, e.target.value)}
                                                  placeholder={`Option ${opt.option_key} text...`}
                                                  className="w-full h-8 px-2.5 bg-black/40 border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
                                                />
                                              )}

                                              {(format === "image" || format === "mixed") && (
                                                <ImageUploader
                                                  imageUrl={opt.option_image_url ?? null}
                                                  onUpload={(url, mediaId) => handleUpdateBulkOptionImage(qIdx, opt.option_key, url, mediaId)}
                                                  onClear={() => handleUpdateBulkOptionImage(qIdx, opt.option_key, null, null)}
                                                  hint={`Option ${opt.option_key} image`}
                                                  compact
                                                  context="option"
                                                />
                                              )}
                                            </div>

                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleSelectBulkCorrectOption(qIdx, opt.option_key);
                                              }}
                                              title={isCorrect ? "Correct answer selected" : "Click to mark as correct"}
                                              className={`shrink-0 w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer mt-0.5 ${
                                                isCorrect
                                                  ? "bg-emerald-500 text-white shadow-sm"
                                                  : "bg-white/[0.04] text-slate-500 hover:text-white border border-white/[0.06]"
                                              }`}
                                            >
                                              <Check size={13} className={isCorrect ? "stroke-[2.5]" : "opacity-40"} />
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Optional Explanation */}
                                  <div className="space-y-1">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                      <Lightbulb size={11} className="text-amber-400" />
                                      Explanation <span className="text-[8.5px] text-slate-500 font-semibold">(Optional)</span>
                                    </label>
                                    <textarea
                                      value={q.explanation}
                                      onChange={(e) => handleUpdateBulkExplanation(qIdx, e.target.value)}
                                      placeholder="Explain the solution concept..."
                                      rows={1}
                                      className="w-full resize-none px-3 py-2 bg-[#111928] border border-white/[0.08] rounded-xl text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-all"
                                    />
                                  </div>

                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}

                      {/* Bottom Add Question Button */}
                      <button
                        type="button"
                        onClick={handleAddBulkQuestion}
                        className="w-full py-3 rounded-2xl border border-dashed border-white/[0.15] hover:border-indigo-400/50 hover:bg-indigo-500/[0.03] text-slate-400 hover:text-indigo-300 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Plus size={15} />
                        Add Another Question
                      </button>
                    </div>
                  )}

                  {/* Bulk Actions Sticky Bottom Bar */}
                  <div className="px-6 py-3.5 border-t border-white/[0.08] bg-black/40 flex items-center justify-between shrink-0 select-none">
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-bold text-white">
                        {bulkTotal} Questions
                      </span>
                      <span className="text-slate-500">•</span>
                      <span className="text-emerald-400 font-semibold">
                        {bulkReadyCount} Ready
                      </span>
                      {bulkIncompleteCount > 0 && (
                        <>
                          <span className="text-slate-500">•</span>
                          <span className="text-amber-400 font-semibold">
                            {bulkIncompleteCount} Incomplete
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      {bulkViewMode === "editor" ? (
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("preview")}
                          className="px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Eye size={13} />
                          Preview All
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("editor")}
                          className="px-3.5 py-2 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                        >
                          <Pencil size={13} />
                          Return to Editor
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={onClose}
                        disabled={isBulkSubmitting}
                        className="px-4 py-2 rounded-xl border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={handleBulkSubmit}
                        disabled={isBulkSubmitting || bulkTotal === 0}
                        className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-indigo-500/25 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                      >
                        {isBulkSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Creating Questions...
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            Create All ({bulkTotal}) Questions
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                </div>
              ) : (
                /* WORKFLOW 3: IN-STUDIO BULK FILE IMPORT WORKSPACE (Reference Image 3) */
                <div className="overflow-y-auto bg-white/[0.005] h-full" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.1) transparent" }}>
                  <InStudioBulkUploadWorkspace
                    metadata={metadata}
                    commonParameters={{
                      sessionType,
                      languageId,
                      difficultyId,
                      classId: audience === "student" ? classId : undefined,
                      subjectId: audience === "student" ? subjectId : undefined,
                      examCategoryId: audience === "aspirant" ? examCategoryId : undefined,
                      examSubjectId: audience === "aspirant" ? examSubjectId : undefined,
                      marks,
                      negativeMarks
                    }}
                    role={role}
                    onSuccess={() => {
                      if (onBulkCreateSuccess) onBulkCreateSuccess();
                      onClose();
                    }}
                    onCancel={() => setWorkflowMode("single")}
                  />
                </div>
              )}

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

        </div>

      </motion.div>
    </div>
  );
}
