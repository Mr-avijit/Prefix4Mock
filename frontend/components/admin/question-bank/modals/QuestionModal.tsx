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
  ImageIcon,
} from "lucide-react";
import { Question, QuestionType } from "@/types/question";
import toast from "react-hot-toast";
import { bulkCreateQuestions } from "@/lib/actions/question";
import {
  resolveQuestionSlotMedia,
  resolveOptionSlotMedia,
  serializeQuestionMediaContent,
} from "@/lib/utils/questionMedia";
import {
  getSubjectsForClass,
  type ClassSubjectMappingDto,
  type ExamCategorySubjectMappingDto,
} from "@/lib/api/taxonomy";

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
    subjects: Array<{
      id: string;
      name: string;
      code: string;
      class_ids?: string[];
      exam_category_ids?: string[];
    }>;
    topics: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    classSubjects?: ClassSubjectMappingDto[];
    examCategorySubjects?: ExamCategorySubjectMappingDto[];
    mocks?: Array<{ id: string; title: string; mock_code: string; scheduled_at?: string; starts_at?: string; status?: string }>;
  };
  onOpenBulkUpload?: () => void;
  onBulkCreateSuccess?: () => void;
  role?: "admin" | "expert";
  initialWorkflowMode?: WorkflowMode;
}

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

  // Scoped Topic (shared downstream selector for chosen Subject)
  const [topicId, setTopicId] = useState("");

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
  const [isImageUploading, setIsImageUploading] = useState(false);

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
      const isAspirantQuestion =
        question.question_target === "aspirant" ||
        Boolean(question.exam_category_id || question.exam_id);
      if (isAspirantQuestion) {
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
      setTopicId(question.topic_id || "");

      // Hydrate Statement & durable media reference (preferring fresh media URL over legacy JSON URL)
      const hydratedStatement = resolveQuestionSlotMedia(question, "statement");
      setQuestionText(hydratedStatement.text);
      setQuestionImage(hydratedStatement.url);
      setQuestionImageMediaId(hydratedStatement.mediaId);

      // Hydrate Explanation & durable media reference
      const hydratedExplanation = resolveQuestionSlotMedia(question, "explanation");
      setExplanationText(hydratedExplanation.text);
      setExplanationImage(hydratedExplanation.url);
      setExplanationImageMediaId(hydratedExplanation.mediaId);

      // Determine content mode based on hydrated statement data
      if (hydratedStatement.text && (hydratedStatement.url || hydratedStatement.mediaId)) {
        setContentMode("mixed");
      } else if (hydratedStatement.url || hydratedStatement.mediaId) {
        setContentMode("image");
      } else {
        setContentMode("text");
      }

      // Hydrate Options & option media references
      if (question.options && question.options.length > 0) {
        const mapped = ["A", "B", "C", "D"].map((key, idx) => {
          const existing = question.options?.find(o => o.option_key === key);
          const resolvedOptMedia = existing
            ? resolveOptionSlotMedia(existing, question.media)
            : { url: null, mediaId: null };
          return {
            option_key: key,
            option_text: existing?.option_text || "",
            option_image_url: resolvedOptMedia.url,
            media_id: resolvedOptMedia.mediaId,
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
      const defaultClassId = metadata.classes[0]?.id || "";
      const defaultClassSubjects = defaultClassId
        ? getSubjectsForClass(metadata.subjects, metadata.classSubjects, defaultClassId)
        : [];
      setClassId(defaultClassId);
      setSubjectId(defaultClassSubjects[0]?.id || "");
      setExamCategoryId("");
      setExamSubjectId("");
      setTopicId("");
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
      if (!questionImage && !questionImageMediaId) errs.questionImage = "Question diagram/image upload is required.";
    }

    options.forEach(opt => {
      const key = `option_${opt.option_key}`;
      if (contentMode === "text") {
        if (!opt.option_text.trim()) errs[key] = `Option ${opt.option_key} text is required.`;
      }
      if (contentMode === "image") {
        if (!opt.option_image_url && !opt.media_id) errs[key] = `Option ${opt.option_key} image is required.`;
      }
      if (contentMode === "mixed") {
        if (!opt.option_text.trim() && !opt.option_image_url && !opt.media_id) {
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
    if (isImageUploading) {
      toast.error("Please wait for active image uploads to complete before saving.");
      return;
    }
    setHasAttemptedSubmit(true);
    if (hasErrors) {
      toast.error("Validation failed. Please resolve all required fields.");
      return;
    }

    const statementHasImage = contentMode === "image" || contentMode === "mixed";
    const activeStatementImage = statementHasImage ? questionImage : null;
    const activeStatementMediaId = statementHasImage ? questionImageMediaId : null;

    const serializedStatement = serializeQuestionMediaContent({
      text: contentMode === "text" || contentMode === "mixed" ? questionText.trim() : "",
      image: activeStatementImage,
      mediaId: activeStatementMediaId,
    });

    const serializedExplanation = serializeQuestionMediaContent({
      text: explanationText.trim(),
      image: explanationImage,
      mediaId: explanationImageMediaId,
    });

    const mediaIds: string[] = [];
    if (activeStatementMediaId) mediaIds.push(activeStatementMediaId);
    if (explanationImageMediaId) mediaIds.push(explanationImageMediaId);
    if (statementHasImage) {
      options.forEach(opt => {
        if (opt.media_id && !mediaIds.includes(opt.media_id)) mediaIds.push(opt.media_id);
      });
    }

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
        option_image_url: statementHasImage ? opt.option_image_url : null,
        media_id: statementHasImage ? (opt.media_id || null) : null,
        is_correct: opt.is_correct,
        sort_order: opt.sort_order
      })),
      statement_image_media_id: activeStatementMediaId || null,
      explanation_image_media_id: explanationImageMediaId || null,
      media_ids: mediaIds,
      sync_media: true,
      audience,
      subject_id: audience === "student" ? subjectId : examSubjectId,
      topic_id: topicId || null,
      exam_category_id: audience === "aspirant" ? (examCategoryId || null) : null,
      exam_id: audience === "aspirant" ? (examCategoryId || null) : null,
      class_id: audience === "student" ? (classId || null) : null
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
        serializedStatement = serializeQuestionMediaContent({
          text: "",
          image: q.image_url || null,
          mediaId: q.image_media_id || null,
        });
      } else if (format === "mixed") {
        serializedStatement = serializeQuestionMediaContent({
          text: q.statement.trim(),
          image: q.image_url || null,
          mediaId: q.image_media_id || null,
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
        image_url: q.image_media_id ? undefined : (q.image_url || undefined),
        image_media_id: q.image_media_id || undefined,
        media_ids: mediaIds.length > 0 ? mediaIds : undefined,
        explanation: q.explanation.trim() || undefined,
        language_id: languageId,
        difficulty_id: difficultyId,
        marks,
        negative_marks: negativeMarks,
        audience,
        subject_id: targetSubjectId,
        topic_id: topicId || null,
        class_id: audience === "student" ? (classId || null) : null,
        exam_category_id: audience === "aspirant" ? (examCategoryId || null) : null,
        exam_id: audience === "aspirant" ? (examCategoryId || null) : null,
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

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pendingModeChange) {
          setPendingModeChange(null);
        } else if (!isSubmitting && !isBulkSubmitting) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, pendingModeChange, isSubmitting, isBulkSubmitting, onClose]);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-text"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-studio-modal-title"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm transition-opacity duration-200"
      />

      {/* Main Workspace Dialog */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 12 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="relative w-full max-w-full sm:w-[96vw] sm:max-w-[1440px] h-full sm:h-[92vh] sm:max-h-[960px] bg-white dark:bg-[#0d1527] border-0 sm:border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* UNIFIED RESPONSIVE STUDIO VIEW */}
        <div className="h-full flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0 gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 bg-violet-500/10 border border-violet-500/20 rounded-xl text-violet-600 dark:text-violet-400 shrink-0">
                <Sparkles size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3
                    id="question-studio-modal-title"
                    className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight"
                  >
                    {mode === "create" ? "Question Authoring Studio" : "Edit Question"}
                  </h3>
                  {mode === "create" ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20 capitalize">
                      {sessionType === "mock" ? "Mock Test" : "Quiz"}
                    </span>
                  ) : question?.question_code ? (
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25">
                      {question.question_code}
                    </span>
                  ) : null}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {mode === "create"
                    ? "Configure taxonomy parameters, then draft or import questions."
                    : "Modify question parameters, statement, options, or explanation."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 self-end sm:self-auto">
              {mode === "create" && (
                <div className="flex items-center p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setWorkflowMode("single")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${workflowMode === "single"
                      ? "bg-violet-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    <Pencil size={13} />
                    <span>Single Entry</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkflowMode("bulk")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${workflowMode === "bulk"
                      ? "bg-violet-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    <Layers size={13} />
                    <span>Bulk Entry</span>
                    {bulkTotal > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${workflowMode === "bulk"
                          ? "bg-white/20 text-white"
                          : "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                          }`}
                      >
                        {bulkTotal}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleTriggerImportFile}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${workflowMode === "import"
                      ? "bg-violet-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                  >
                    <UploadCloud size={13} />
                    <span>Import File</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close authoring studio"
                className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Close (Esc)"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Rejection Alert in Edit Mode */}
          {mode === "edit" && question?.status === "rejected" && question?.rejection_reason && (
            <div className="px-6 py-2.5 bg-rose-50 dark:bg-rose-500/10 border-b border-rose-200 dark:border-rose-500/20 flex items-center justify-between gap-3 text-rose-800 dark:text-rose-200 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/25 shrink-0">
                  Revision Feedback
                </span>
                <p className="text-xs font-medium truncate">
                  &ldquo;{question.rejection_reason}&rdquo;
                </p>
              </div>
              <span className="text-[10px] text-rose-600 dark:text-rose-400 shrink-0 hidden sm:inline">
                Saving changes will resubmit for admin approval.
              </span>
            </div>
          )}

          {/* Body Layout */}
          <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden relative">
            <div className="lg:h-full grid grid-cols-1 lg:grid-cols-[320px_1fr]">
              {/* Left sidebar: Question Parameters Panel */}
              <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 lg:overflow-y-auto bg-slate-50/70 dark:bg-[#0a1020]">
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
                  topicId={topicId}
                  setTopicId={setTopicId}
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

              {/* Right workspace: Single Entry OR Bulk Entry OR File Import */}
              {workflowMode === "single" ? (
                <div className="lg:overflow-y-auto bg-white dark:bg-[#0d1527]">
                  <QuestionContentWorkspace
                    contentMode={contentMode}
                    setContentMode={handleModeSwitchRequest}
                    questionText={questionText}
                    setQuestionText={setQuestionText}
                    questionImage={questionImage}
                    questionImageMediaId={questionImageMediaId}
                    setQuestionImage={handleQuestionImageChange}
                    options={options}
                    handleOptionTextChange={handleOptionTextChange}
                    handleOptionImageChange={handleOptionImageChange}
                    handleCorrectOptionSelect={handleCorrectOptionSelect}
                    explanationText={explanationText}
                    setExplanationText={setExplanationText}
                    explanationImage={explanationImage}
                    explanationImageMediaId={explanationImageMediaId}
                    setExplanationImage={handleExplanationImageChange}
                    questionId={mode === "edit" ? question?.id : undefined}
                    onUploadingChange={setIsImageUploading}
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
                <div className="flex flex-col lg:h-full lg:overflow-hidden bg-white dark:bg-[#0d1527]">
                  <BulkQuestionNavigator
                    questions={bulkQuestions}
                    activeQuestionIndex={activeBulkIndex}
                    onSelectQuestion={handleSelectNavigatorQuestion}
                    onAddQuestion={handleAddBulkQuestion}
                    onSwitchToPreview={() => setBulkViewMode("preview")}
                    mode={bulkViewMode}
                  />

                  <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {bulkViewMode === "editor" ? "Drafting Mode" : "Preview Mode"}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {bulkTotal} Questions ({bulkReadyCount} Ready)
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center p-0.5 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("editor")}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${bulkViewMode === "editor"
                            ? "bg-violet-600 text-white"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                        >
                          <Pencil size={12} />
                          Editor
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("preview")}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${bulkViewMode === "preview"
                            ? "bg-violet-600 text-white"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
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
                          className="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus size={13} />
                          Add Question
                        </button>
                      )}
                    </div>
                  </div>

                  {bulkViewMode === "preview" ? (
                    <BulkQuestionPreview
                      questions={bulkQuestions}
                      initialIndex={activeBulkIndex}
                      onEditQuestion={(idx) => {
                        setActiveBulkIndex(idx);
                        setBulkQuestions((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, isExpanded: true } : q))
                        );
                        setBulkViewMode("editor");
                        setTimeout(() => {
                          document
                            .getElementById(`bulk-card-${bulkQuestions[idx]?.id}`)
                            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
                        negativeMarks,
                      }}
                    />
                  ) : (
                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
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
                            className={`rounded-2xl border transition-colors overflow-hidden ${isCardActive ? "ring-2 ring-violet-500/30 border-violet-500/60" : ""
                              } ${bulkAttemptedSubmit && !isReady
                                ? "border-rose-400 bg-rose-50/40 dark:bg-rose-500/[0.03]"
                                : isReady
                                  ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40"
                                  : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/20"
                              }`}
                          >
                            {/* Card Header */}
                            <div
                              onClick={() => handleToggleExpandBulkQuestion(qIdx)}
                              className="px-5 py-3.5 flex flex-wrap items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors select-none gap-2"
                            >
                              <div className="flex items-center gap-3">
                                <span
                                  className={`w-7 h-7 rounded-lg font-mono font-bold text-xs flex items-center justify-center border transition-colors ${isCardActive
                                    ? "bg-violet-600 text-white border-violet-500"
                                    : "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25"
                                    }`}
                                >
                                  {qIdx + 1}
                                </span>

                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                                      Question #{qIdx + 1}
                                    </h5>

                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-violet-700 dark:text-violet-300 flex items-center gap-1">
                                      {format === "text" && <FileText size={10} />}
                                      {format === "image" && <ImageIcon size={10} />}
                                      {format === "mixed" && <Sparkles size={10} />}
                                      <span>
                                        {format === "text"
                                          ? "Text Only"
                                          : format === "image"
                                            ? "Image Only"
                                            : "Text + Image"}
                                      </span>
                                    </span>
                                  </div>

                                  {(q.statement.trim() || q.image_url) && (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[280px] sm:max-w-[400px]">
                                      {q.statement.trim() || (q.image_url ? "(Diagram Image)" : "")}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div
                                className="flex items-center gap-2"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isReady ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
                                    <CheckCircle2 size={12} /> Ready
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-400 text-[10px] font-semibold">
                                    <AlertCircle size={12} /> {status.statusLabel}
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleDuplicateBulkQuestion(qIdx)}
                                  title="Duplicate this question"
                                  className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  <Copy size={13} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleDeleteBulkQuestion(qIdx)}
                                  disabled={bulkQuestions.length <= 1}
                                  title={
                                    bulkQuestions.length <= 1
                                      ? "At least one question required"
                                      : "Delete question"
                                  }
                                  className="p-1.5 rounded-lg hover:bg-rose-500/10 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                                >
                                  <Trash2 size={13} />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleToggleExpandBulkQuestion(qIdx)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                >
                                  {q.isExpanded ? (
                                    <ChevronUp size={14} />
                                  ) : (
                                    <ChevronDown size={14} />
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Card Body */}
                            <AnimatePresence>
                              {q.isExpanded && (
                                <motion.div
                                  initial={{ opacity: 0, height: 0 }}
                                  animate={{ opacity: 1, height: "auto" }}
                                  exit={{ opacity: 0, height: 0 }}
                                  transition={{ duration: 0.15 }}
                                  className="px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                                    <div className="flex items-center gap-2 shrink-0">
                                      <FileText className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                                        Content Format
                                      </span>
                                    </div>
                                    <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex-wrap gap-1">
                                      {(["text", "image", "mixed"] as const).map((fmt) => {
                                        const isSelected = format === fmt;
                                        return (
                                          <button
                                            key={fmt}
                                            type="button"
                                            onClick={() => handleUpdateBulkContentFormat(qIdx, fmt)}
                                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${isSelected
                                              ? "bg-violet-600 text-white"
                                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                              }`}
                                          >
                                            {fmt === "text" && <FileText className="w-3 h-3" />}
                                            {fmt === "image" && <ImageIcon className="w-3 h-3" />}
                                            {fmt === "mixed" && <Sparkles className="w-3 h-3" />}
                                            <span>
                                              {fmt === "text"
                                                ? "Text Only"
                                                : fmt === "image"
                                                  ? "Image Only"
                                                  : "Text + Image"}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Dynamic Statement & Image Editor */}
                                  <div className="space-y-2">
                                    {(format === "text" || format === "mixed") && (
                                      <div className="space-y-0">
                                        <div className="flex items-center justify-between pb-1.5">
                                          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                            <Pencil
                                              size={11}
                                              className="text-violet-600 dark:text-violet-400"
                                            />
                                            Question Statement{" "}
                                            <span className="text-rose-500">*</span>
                                          </label>
                                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                            LaTeX ($...$) supported
                                          </span>
                                        </div>
                                        <RichTextToolbar
                                          onInsertSyntax={(
                                            prefix,
                                            suffix = "",
                                            defaultText = ""
                                          ) => {
                                            const current = q.statement || "";
                                            handleUpdateBulkStatement(
                                              qIdx,
                                              current +
                                              (current ? " " : "") +
                                              `${prefix}${defaultText}${suffix}`
                                            );
                                          }}
                                        />
                                        <textarea
                                          value={q.statement}
                                          onChange={(e) =>
                                            handleUpdateBulkStatement(qIdx, e.target.value)
                                          }
                                          placeholder="Type question statement here..."
                                          rows={format === "mixed" ? 2 : 3}
                                          className="w-full resize-none px-3.5 py-2.5 bg-white dark:bg-[#0a101f] border border-slate-200 dark:border-slate-700 rounded-b-xl border-t-0 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 leading-relaxed"
                                        />
                                      </div>
                                    )}

                                    {(format === "image" || format === "mixed") && (
                                      <div className="space-y-1.5">
                                        <div className="flex items-center justify-between">
                                          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                            <ImageIcon size={11} className="text-sky-500" />
                                            Question Diagram / Image{" "}
                                            <span className="text-rose-500">*</span>
                                          </label>
                                          <span className="text-[10px] text-slate-500">
                                            Max 15MB • JPG, PNG, WebP
                                          </span>
                                        </div>
                                        <ImageUploader
                                          imageUrl={q.image_url ?? null}
                                          onUpload={(url, mediaId) =>
                                            handleUpdateBulkImage(qIdx, url, mediaId)
                                          }
                                          onClear={() => handleUpdateBulkImage(qIdx, null, null)}
                                          hint="Upload Question diagram (Max 15MB)"
                                          compact={format === "mixed"}
                                          context="statement"
                                        />
                                      </div>
                                    )}
                                  </div>

                                  {/* Answer Options */}
                                  <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1">
                                        <CheckCircle2
                                          size={11}
                                          className="text-violet-600 dark:text-violet-400"
                                        />
                                        Answer Options (Select 1 Correct)
                                        <span className="text-rose-500">*</span>
                                      </label>

                                      <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                        <span>Correct:</span>
                                        {q.options.slice(0, 4).map((opt) => {
                                          const isCorrect = q.correct_option === opt.option_key;
                                          return (
                                            <button
                                              key={opt.option_key}
                                              type="button"
                                              onClick={() =>
                                                handleSelectBulkCorrectOption(qIdx, opt.option_key)
                                              }
                                              className={`w-5 h-5 rounded-md font-mono font-bold text-[10px] flex items-center justify-center transition-colors cursor-pointer ${isCorrect
                                                ? "bg-emerald-600 text-white"
                                                : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                                }`}
                                            >
                                              {opt.option_key}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    <div className="grid gap-2.5 grid-cols-1 md:grid-cols-2">
                                      {q.options.slice(0, 4).map((opt) => {
                                        const isCorrect = q.correct_option === opt.option_key;

                                        return (
                                          <div
                                            key={opt.option_key}
                                            onClick={() =>
                                              handleSelectBulkCorrectOption(qIdx, opt.option_key)
                                            }
                                            className={`flex items-start gap-2.5 p-3 rounded-2xl border transition-colors cursor-pointer ${isCorrect
                                              ? "border-emerald-400 dark:border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/[0.08]"
                                              : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 hover:border-slate-300 dark:hover:border-slate-700"
                                              }`}
                                          >
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleSelectBulkCorrectOption(qIdx, opt.option_key);
                                              }}
                                              title={
                                                isCorrect
                                                  ? "Correct answer selected"
                                                  : "Click to select as correct"
                                              }
                                              className={`w-7 h-7 rounded-xl text-xs font-bold font-mono flex items-center justify-center shrink-0 border select-none mt-0.5 ${isCorrect
                                                ? "bg-emerald-600 text-white border-emerald-500"
                                                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                                }`}
                                            >
                                              {opt.option_key}
                                            </button>

                                            <div
                                              className="flex-1 min-w-0 space-y-2"
                                              onClick={(e) => e.stopPropagation()}
                                            >
                                              {(format === "text" || format === "mixed") && (
                                                <input
                                                  type="text"
                                                  value={opt.option_text}
                                                  onChange={(e) =>
                                                    handleUpdateBulkOptionText(
                                                      qIdx,
                                                      opt.option_key,
                                                      e.target.value
                                                    )
                                                  }
                                                  placeholder={`Option ${opt.option_key} text...`}
                                                  className="w-full h-8 px-2.5 bg-white dark:bg-[#0a101f] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                                                />
                                              )}

                                              {(format === "image" || format === "mixed") && (
                                                <ImageUploader
                                                  imageUrl={opt.option_image_url ?? null}
                                                  onUpload={(url, mediaId) =>
                                                    handleUpdateBulkOptionImage(
                                                      qIdx,
                                                      opt.option_key,
                                                      url,
                                                      mediaId
                                                    )
                                                  }
                                                  onClear={() =>
                                                    handleUpdateBulkOptionImage(
                                                      qIdx,
                                                      opt.option_key,
                                                      null,
                                                      null
                                                    )
                                                  }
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
                                              title={
                                                isCorrect
                                                  ? "Correct answer selected"
                                                  : "Click to mark as correct"
                                              }
                                              className={`shrink-0 w-6 h-6 rounded-lg flex items-center justify-center transition-colors cursor-pointer mt-0.5 ${isCorrect
                                                ? "bg-emerald-600 text-white"
                                                : "bg-slate-200 dark:bg-slate-800 text-slate-500 border border-slate-300 dark:border-slate-700"
                                                }`}
                                            >
                                              <Check
                                                size={13}
                                                className={isCorrect ? "stroke-[2.5]" : "opacity-40"}
                                              />
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                                      <Lightbulb size={11} className="text-amber-500" />
                                      Explanation{" "}
                                      <span className="text-[10px] text-slate-400 font-normal">
                                        (Optional)
                                      </span>
                                    </label>
                                    <textarea
                                      value={q.explanation}
                                      onChange={(e) =>
                                        handleUpdateBulkExplanation(qIdx, e.target.value)
                                      }
                                      placeholder="Explain the solution concept..."
                                      rows={1}
                                      className="w-full resize-none px-3 py-2 bg-white dark:bg-[#0a101f] border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                                    />
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}

                      <button
                        type="button"
                        onClick={handleAddBulkQuestion}
                        className="w-full py-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-violet-500 hover:bg-violet-50/50 dark:hover:bg-violet-500/[0.04] text-slate-500 dark:text-slate-400 hover:text-violet-700 dark:hover:text-violet-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Plus size={15} />
                        Add Another Question
                      </button>
                    </div>
                  )}

                  {/* Bulk Sticky Bottom Bar */}
                  <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {bulkTotal} Questions
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {bulkReadyCount} Ready
                      </span>
                      {bulkIncompleteCount > 0 && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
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
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Eye size={13} />
                          Preview All
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBulkViewMode("editor")}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                        >
                          <Pencil size={13} />
                          Return to Editor
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={onClose}
                        disabled={isBulkSubmitting}
                        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={handleBulkSubmit}
                        disabled={isBulkSubmitting || bulkTotal === 0}
                        className="px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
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
                <div className="lg:overflow-y-auto bg-white dark:bg-[#0d1527] h-full">
                  <InStudioBulkUploadWorkspace
                    metadata={metadata}
                    commonParameters={{
                      sessionType,
                      languageId,
                      difficultyId,
                      audience,
                      classId: audience === "student" ? classId : undefined,
                      subjectId: audience === "student" ? subjectId : undefined,
                      examCategoryId: audience === "aspirant" ? examCategoryId : undefined,
                      examSubjectId: audience === "aspirant" ? examSubjectId : undefined,
                      topicId: topicId || undefined,
                      marks,
                      negativeMarks,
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
                <div className="absolute inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm z-40 flex items-center justify-center p-4">
                  <motion.div
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="w-full max-w-md bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-2xl space-y-4 text-slate-900 dark:text-white"
                  >
                    <div className="flex items-center gap-3 select-none">
                      <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <ArrowLeftRight className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Switch Content Format?
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Content visibility notice
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Switching between Text Only, Image Only, and Text + Image may hide content
                      previously entered in other fields. Your text and images remain in draft state.
                    </p>
                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setPendingModeChange(null)}
                        className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={confirmModeSwitch}
                        className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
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
