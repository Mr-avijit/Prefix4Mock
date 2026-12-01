"use client";

import React, { useState, useRef } from "react";
import { 
  Upload, 
  FileText, 
  FileCode, 
  Download, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  X, 
  Check, 
  Eye, 
  Trash2, 
  Copy, 
  ChevronDown, 
  ChevronUp, 
  Loader2, 
  FolderOpen, 
  Sparkles, 
  HelpCircle,
  Pencil,
  RotateCcw
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import { bulkCreateQuestions } from "@/lib/actions/question";
import { formatBytes } from "@/lib/services/media.service";

interface InStudioBulkUploadWorkspaceProps {
  metadata?: {
    languages?: Array<{ id: string; name: string; code: string }>;
    difficulties?: Array<{ id: string; name: string; code: string }>;
    classes?: Array<{ id: string; name: string; code: string }>;
    exams?: Array<{ id: string; name: string; code: string }>;
    subjects?: Array<{ id: string; name: string; code: string }>;
  };
  commonParameters?: {
    sessionType?: "quiz" | "mock";
    languageId?: string;
    difficultyId?: string;
    audience?: "student" | "aspirant";
    classId?: string;
    subjectId?: string;
    examCategoryId?: string;
    examSubjectId?: string;
    topicId?: string;
    marks?: number;
    negativeMarks?: number;
  };
  role?: "admin" | "expert";
  onSuccess: () => void;
  onCancel: () => void;
}

export interface EditableImportQuestion {
  id: string;
  statement: string;
  content_format: "text" | "image" | "mixed";
  image_url?: string | null;
  options: Array<{
    option_key: string;
    option_text: string;
    option_image_url?: string | null;
    is_correct: boolean;
  }>;
  correct_option: string;
  explanation?: string;
  difficulty?: string;
  language?: string;
  audience?: string;
  class_name?: string;
  exam_category_name?: string;
  subject_name?: string;
  topic_name?: string;
  marks?: number;
  negative_marks?: number;
  session_type?: string;
  isExpanded: boolean;
}

// RFC-compliant CSV parser
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = "";
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (insideQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentVal += '"';
          i++;
        } else {
          insideQuotes = false;
        }
      } else {
        currentVal += char;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
      } else if (char === ",") {
        currentRow.push(currentVal.trim());
        currentVal = "";
      } else if (char === "\r") {
        // Skip
      } else if (char === "\n") {
        currentRow.push(currentVal.trim());
        if (currentRow.some(col => col !== "")) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentVal = "";
      } else {
        currentVal += char;
      }
    }
  }

  if (currentVal || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    if (currentRow.some(col => col !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export default function InStudioBulkUploadWorkspace({
  metadata,
  commonParameters,
  role = "admin",
  onSuccess,
  onCancel
}: InStudioBulkUploadWorkspaceProps) {
  // --- WORKFLOW STAGES ---
  // stage: "select" (Stage 1) -> "uploading" (Stage 2) -> "review" (Stage 3 & 4)
  const [stage, setStage] = useState<"select" | "uploading" | "review">("select");
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState("Uploading file...");
  const [autoApprove, setAutoApprove] = useState(false);
  const [deleteConfirmIndex, setDeleteConfirmIndex] = useState<number | null>(null);
  const [filterView, setFilterView] = useState<"all" | "ready" | "attention">("all");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Imported Questions State
  const [questions, setQuestions] = useState<EditableImportQuestion[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- DOWNLOAD TEMPLATES ---
  const handleDownloadCsv = () => {
    const csvContent =
      "statement,option_a,option_b,option_c,option_d,correct_option,question_type,difficulty,language,class_name,subject_name,marks,negative_marks,explanation\n" +
      '"What is the SI unit of electric force?","Newton","Joule","Watt","Pascal","A","single_choice","Easy","English","Class 10","Physics",1.0,0.25,"Force is measured in Newtons (N)."\n' +
      '"Which organelle is known as the powerhouse of the cell?","Nucleus","Mitochondria","Ribosome","Golgi Apparatus","B","single_choice","Medium","English","Class 9","Biology",1.0,0.25,"Mitochondria produces ATP."';
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "prefix4mock_question_template.csv";
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV template downloaded.");
  };

  const handleDownloadJson = () => {
    const jsonSample = [
      {
        statement: "What is the SI unit of electric force?",
        options: [
          { option_key: "A", option_text: "Newton", is_correct: true },
          { option_key: "B", option_text: "Joule", is_correct: false },
          { option_key: "C", option_text: "Watt", is_correct: false },
          { option_key: "D", option_text: "Pascal", is_correct: false }
        ],
        correct_option: "A",
        difficulty: "Easy",
        language: "English",
        marks: 1.0,
        negative_marks: 0.25,
        explanation: "Force is measured in Newtons (N)."
      },
      {
        statement: "Which organelle is known as the powerhouse of the cell?",
        options: [
          { option_key: "A", option_text: "Nucleus", is_correct: false },
          { option_key: "B", option_text: "Mitochondria", is_correct: true },
          { option_key: "C", option_text: "Ribosome", is_correct: false },
          { option_key: "D", option_text: "Golgi Apparatus", is_correct: false }
        ],
        correct_option: "B",
        difficulty: "Medium",
        language: "English",
        marks: 1.0,
        negative_marks: 0.25,
        explanation: "Mitochondria generates ATP."
      }
    ];
    const blob = new Blob([JSON.stringify(jsonSample, null, 2)], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "prefix4mock_question_template.json";
    link.click();
    URL.revokeObjectURL(url);
    toast.success("JSON template downloaded.");
  };

  // --- PARSE AND ORGANIZE FILE (STAGE 2 -> STAGE 3) ---
  const processFile = async (selectedFile: File) => {
    const isCsv = selectedFile.name.endsWith(".csv");
    const isJson = selectedFile.name.endsWith(".json");

    if (!isCsv && !isJson) {
      toast.error("Please upload a valid .csv or .json file.");
      return;
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      toast.error("File exceeds maximum allowed size of 20MB.");
      return;
    }

    setFile(selectedFile);
    setStage("uploading");
    setUploadProgress(15);
    setUploadMessage("Uploading file...");

    // Smooth upload progress animation
    await new Promise(r => setTimeout(r, 200));
    setUploadProgress(45);
    setUploadMessage("Reading file stream...");

    try {
      const text = await selectedFile.text();
      setUploadProgress(75);
      setUploadMessage("Parsing and resolving questions...");

      await new Promise(r => setTimeout(r, 250));

      const parsedQuestions: EditableImportQuestion[] = [];

      if (isJson) {
        let rawData: any = JSON.parse(text);
        if (!Array.isArray(rawData)) {
          if (rawData.questions && Array.isArray(rawData.questions)) {
            rawData = rawData.questions;
          } else {
            throw new Error("Invalid JSON. Expected an array of question objects.");
          }
        }

        rawData.forEach((item: any, i: number) => {
          const stmt = String(item.statement || item.question_text || "").trim();
          const img = String(item.image_url || item.image || "").trim() || null;
          const format = img && stmt ? "mixed" : img ? "image" : "text";

          let rawOptions: any[] = [];
          if (Array.isArray(item.options)) {
            rawOptions = item.options;
          } else {
            ["A", "B", "C", "D"].forEach(k => {
              rawOptions.push({
                option_key: k,
                option_text: String(item[`option_${k.toLowerCase()}`] || item[`option${k}`] || "").trim(),
                is_correct: String(item.correct_option || "").toUpperCase().trim() === k
              });
            });
          }

          const correctOpt = String(item.correct_option || item.correct_answer || "").toUpperCase().trim();

          parsedQuestions.push({
            id: `import_q_${i + 1}`,
            statement: stmt,
            content_format: format,
            image_url: img,
            options: ["A", "B", "C", "D"].map((key, oIdx) => {
              const opt = rawOptions[oIdx] || {};
              return {
                option_key: key,
                option_text: String(opt.option_text || opt.text || "").trim(),
                option_image_url: opt.option_image_url || null,
                is_correct: opt.is_correct || correctOpt === key
              };
            }),
            correct_option: correctOpt,
            explanation: String(item.explanation || "").trim(),
            difficulty: String(item.difficulty || "Medium").trim(),
            language: String(item.language || "English").trim(),
            audience: item.audience ? String(item.audience).trim().toLowerCase() : undefined,
            class_name: item.class_name || item.class ? String(item.class_name || item.class).trim() : undefined,
            exam_category_name:
              item.exam_category_name || item.exam_category
                ? String(item.exam_category_name || item.exam_category).trim()
                : undefined,
            subject_name:
              item.subject_name || item.subject ? String(item.subject_name || item.subject).trim() : undefined,
            topic_name: item.topic_name || item.topic ? String(item.topic_name || item.topic).trim() : undefined,
            marks: Number(item.marks) > 0 ? Number(item.marks) : (commonParameters?.marks ?? 1.0),
            negative_marks: Number(item.negative_marks) >= 0 ? Number(item.negative_marks) : (commonParameters?.negativeMarks ?? 0.25),
            session_type: commonParameters?.sessionType || "quiz",
            isExpanded: i === 0 // expand first card by default
          });
        });
      } else {
        // CSV Parsing
        const rows = parseCSV(text);
        if (rows.length < 2) {
          throw new Error("CSV file must contain a header row and at least one data row.");
        }

        const headers = rows[0].map(h => h.toLowerCase().trim().replace(/[\s_-]+/g, "_"));
        const getCol = (row: string[], name: string) => {
          const idx = headers.indexOf(name);
          return idx !== -1 && row[idx] !== undefined ? row[idx].trim() : "";
        };

        for (let i = 1; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.every(c => c === "")) continue;

          const stmt = getCol(row, "statement") || getCol(row, "question_text");
          const img = getCol(row, "image_url") || getCol(row, "image");
          const format = img && stmt ? "mixed" : img ? "image" : "text";

          const correctOpt = (getCol(row, "correct_option") || getCol(row, "correct_answer") || getCol(row, "answer")).toUpperCase();

          const options = ["a", "b", "c", "d"].map((k, oIdx) => {
            const letter = k.toUpperCase();
            const textVal = getCol(row, `option_${k}`) || getCol(row, `option${k}`);
            const imgVal = getCol(row, `option_${k}_image`) || getCol(row, `option${k}_image`);
            return {
              option_key: letter,
              option_text: textVal,
              option_image_url: imgVal || null,
              is_correct: correctOpt === letter
            };
          });

          parsedQuestions.push({
            id: `import_q_${i}`,
            statement: stmt,
            content_format: format,
            image_url: img || null,
            options,
            correct_option: correctOpt,
            explanation: getCol(row, "explanation"),
            difficulty: getCol(row, "difficulty") || "Medium",
            language: getCol(row, "language") || "English",
            audience: getCol(row, "audience")?.toLowerCase() || undefined,
            class_name: getCol(row, "class_name") || getCol(row, "class") || undefined,
            exam_category_name:
              getCol(row, "exam_category_name") || getCol(row, "exam_category") || undefined,
            subject_name: getCol(row, "subject_name") || getCol(row, "subject") || undefined,
            topic_name: getCol(row, "topic_name") || getCol(row, "topic") || undefined,
            marks: Number(getCol(row, "marks")) || (commonParameters?.marks ?? 1.0),
            negative_marks: Number(getCol(row, "negative_marks")) || (commonParameters?.negativeMarks ?? 0.25),
            session_type: commonParameters?.sessionType || "quiz",
            isExpanded: i === 1 // expand first card
          });
        }
      }

      setUploadProgress(100);
      setUploadMessage("Questions organized successfully!");
      await new Promise(r => setTimeout(r, 200));

      setQuestions(parsedQuestions);
      setStage("review");
      toast.success(`Successfully parsed ${parsedQuestions.length} questions from ${selectedFile.name}`);
    } catch (err: any) {
      console.error("[InStudioBulkUpload] Parse error:", err);
      toast.error(err.message || "Failed to parse file. Please verify format.");
      setStage("select");
    }
  };

  // --- VALIDATION HELPER ---
  const validateQuestion = (q: EditableImportQuestion) => {
    const hasStatement = q.content_format === "image" ? !!q.image_url : !!q.statement.trim();
    const hasOptions = q.options.filter(o => o.option_text.trim() || o.option_image_url).length === 4;
    const hasCorrect = q.options.some(o => o.is_correct);

    if (hasStatement && hasOptions && hasCorrect) {
      return { status: "ready", label: "Ready" };
    }
    if (!hasStatement) {
      return { status: "incomplete", label: "Missing Statement" };
    }
    if (!hasCorrect) {
      return { status: "invalid", label: "No Correct Option" };
    }
    return { status: "incomplete", label: "Incomplete Options" };
  };

  // Counts
  const totalCount = questions.length;
  const readyCount = questions.filter(q => validateQuestion(q).status === "ready").length;
  const incompleteCount = questions.filter(q => validateQuestion(q).status === "incomplete").length;
  const invalidCount = questions.filter(q => validateQuestion(q).status === "invalid").length;
  const attentionCount = incompleteCount + invalidCount;

  // Filtered Questions
  const filteredQuestions = questions.filter(q => {
    if (filterView === "ready") return validateQuestion(q).status === "ready";
    if (filterView === "attention") return validateQuestion(q).status !== "ready";
    return true;
  });

  // --- QUESTION ACTIONS (EDIT, DELETE, DUPLICATE) ---
  const handleUpdateStatement = (id: string, text: string) => {
    setQuestions(prev => prev.map(q => q.id === id ? { ...q, statement: text } : q));
  };

  const handleUpdateOptionText = (id: string, key: string, text: string) => {
    setQuestions(prev => prev.map(q => {
      if (q.id !== id) return q;
      return {
        ...q,
        options: q.options.map(o => o.option_key === key ? { ...o, option_text: text } : o)
      };
    }));
  };

  const handleSelectCorrect = (id: string, key: string) => {
    setQuestions(prev => prev.map(q => {
      if (q.id !== id) return q;
      return {
        ...q,
        correct_option: key,
        options: q.options.map(o => ({ ...o, is_correct: o.option_key === key }))
      };
    }));
  };

  const handleUpdateExplanation = (id: string, text: string) => {
    setQuestions(prev => prev.map(q => q.id === id ? { ...q, explanation: text } : q));
  };

  const handleToggleExpand = (id: string) => {
    setQuestions(prev => prev.map(q => q.id === id ? { ...q, isExpanded: !q.isExpanded } : q));
  };

  const handleDuplicate = (id: string) => {
    const target = questions.find(q => q.id === id);
    if (!target) return;
    const cloned: EditableImportQuestion = {
      ...target,
      id: `import_q_${Date.now()}`,
      statement: target.statement + " (Copy)",
      isExpanded: true
    };
    setQuestions(prev => [...prev, cloned]);
    toast.success("Question duplicated into batch.");
  };

  const handleDelete = (index: number) => {
    setQuestions(prev => prev.filter((_, idx) => idx !== index));
    setDeleteConfirmIndex(null);
    toast.success("Question removed from batch.");
  };

  // --- FINAL SUBMISSION (STAGE 6) ---
  const handleFinalSubmit = async () => {
    const validQuestions = questions.filter(q => validateQuestion(q).status === "ready");

    if (validQuestions.length === 0) {
      toast.error("No valid questions ready for import. Please complete required fields.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = validQuestions.map(q => {
        // Find taxonomy IDs from commonParameters or metadata
        const difficultyId = commonParameters?.difficultyId || 
          metadata?.difficulties?.find(d => d.name.toLowerCase() === (q.difficulty || "medium").toLowerCase())?.id ||
          metadata?.difficulties?.[0]?.id || "";

        const languageId = commonParameters?.languageId ||
          metadata?.languages?.find(l => l.name.toLowerCase() === (q.language || "english").toLowerCase())?.id ||
          metadata?.languages?.[0]?.id || "";

        const effectiveAudience: "student" | "aspirant" =
          q.audience === "aspirant" || q.audience === "student"
            ? (q.audience as "student" | "aspirant")
            : q.exam_category_name
              ? "aspirant"
              : q.class_name
                ? "student"
                : commonParameters?.audience ||
                  (commonParameters?.examCategoryId ? "aspirant" : "student");

        const subjectId =
          effectiveAudience === "student"
            ? commonParameters?.subjectId || undefined
            : commonParameters?.examSubjectId || undefined;

        const classId =
          effectiveAudience === "student"
            ? commonParameters?.classId || null
            : null;
        const examCategoryId =
          effectiveAudience === "aspirant"
            ? commonParameters?.examCategoryId || null
            : null;
        const topicId = commonParameters?.topicId || null;

        return {
          statement: q.content_format === "image" && q.image_url
            ? JSON.stringify({ text: "", image: q.image_url })
            : q.content_format === "mixed" && q.image_url
            ? JSON.stringify({ text: q.statement, image: q.image_url })
            : q.statement,
          question_type: "single_choice",
          audience: effectiveAudience,
          difficulty_id: difficultyId,
          language_id: languageId,
          ...(subjectId && !q.subject_name ? { subject_id: subjectId } : {}),
          ...(q.subject_name ? { subject_name: q.subject_name } : {}),
          ...(q.class_name ? { class_name: q.class_name } : { class_id: classId }),
          ...(q.exam_category_name
            ? { exam_category_name: q.exam_category_name }
            : { exam_category_id: examCategoryId, exam_id: examCategoryId }),
          ...(q.topic_name ? { topic_name: q.topic_name } : { topic_id: topicId }),
          session_type: commonParameters?.sessionType || "quiz",
          marks: q.marks || 1.0,
          negative_marks: q.negative_marks || 0.25,
          explanation: q.explanation || null,
          options: q.options.map((o, idx) => ({
            option_key: o.option_key,
            option_text: o.option_text,
            option_image_url: o.option_image_url || null,
            is_correct: o.is_correct,
            sort_order: idx + 1
          }))
        };
      });

      const res = await bulkCreateQuestions({
        questions: payload,
        autoApprove: role === "admin" && autoApprove,
        source: "bulk_file_upload",
        isUpload: true
      });

      if (res && res.success) {
        toast.success(`Successfully imported ${validQuestions.length} questions into Question Bank!`);
        onSuccess();
      } else {
        toast.error(res?.error || "Failed to import questions. Please verify format.");
      }
    } catch (err: any) {
      console.error("[InStudioBulkUpload] Submit error:", err);
      toast.error(err.message || "Failed to complete bulk question creation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // STAGE 2: UPLOADING & PROCESSING
  if (stage === "uploading") {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-[400px]">
        <div className="w-full max-w-md p-8 rounded-2xl bg-white dark:bg-[#0d1527] border border-violet-200 dark:border-violet-500/30 shadow-xl space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center mx-auto">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>

          <div>
            <h4 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Uploading File
            </h4>
            <p className="text-xs font-mono text-violet-700 dark:text-violet-300 mt-1 truncate">
              {file?.name}
            </p>
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{uploadMessage}</span>
              <span className="font-mono font-bold text-violet-700 dark:text-violet-300 tabular-nums">
                {uploadProgress}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <motion.div
                className="h-full bg-violet-600 rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${uploadProgress}%` }}
                transition={{ ease: "easeOut" }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span>{file ? formatBytes(file.size) : "0 B"}</span>
            <button
              type="button"
              onClick={() => setStage("select")}
              className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer font-medium"
            >
              Cancel Upload
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STAGE 3 & 4: STRUCTURED QUESTION REVIEW & EDIT
  if (stage === "review") {
    return (
      <div className="flex flex-col h-full overflow-hidden bg-transparent select-none">
        {/* Top Summary Bar */}
        <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono font-semibold text-violet-700 dark:text-violet-300 bg-violet-500/10 px-2.5 py-1 rounded-lg border border-violet-500/20 truncate max-w-[180px]">
              {file?.name || "Uploaded Batch"}
            </span>

            <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
              <span className="text-slate-600 dark:text-slate-400">Total: {totalCount}</span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="text-emerald-600 dark:text-emerald-400">{readyCount} Ready</span>
              {attentionCount > 0 && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {attentionCount} Needs Attention
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: "all", label: `All (${totalCount})` },
              { id: "ready", label: `Ready (${readyCount})` },
              { id: "attention", label: `Needs Review (${attentionCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterView(f.id as any)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filterView === f.id
                    ? "bg-violet-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800"
                }`}
              >
                {f.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setStage("select")}
              title="Upload different file"
              className="p-1.5 ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Question Navigator Strip */}
        <div className="px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#080d1a] flex items-center gap-1.5 overflow-x-auto shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
            Navigator:
          </span>
          {questions.map((q, idx) => {
            const v = validateQuestion(q);
            const isReady = v.status === "ready";

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  document
                    .getElementById(`import-card-${q.id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold transition-colors cursor-pointer shrink-0 border ${
                  isReady
                    ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                    : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                }`}
              >
                Q{idx + 1} {isReady ? "✓" : "!"}
              </button>
            );
          })}
        </div>

        {/* Scrollable Structured Question Cards List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filteredQuestions.map((q, qIdx) => {
            const v = validateQuestion(q);
            const isReady = v.status === "ready";

            return (
              <div
                key={q.id}
                id={`import-card-${q.id}`}
                className={`rounded-2xl border transition-colors overflow-hidden ${
                  isReady
                    ? "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40"
                    : "border-amber-300 dark:border-amber-500/40 bg-amber-50/30 dark:bg-amber-500/[0.04]"
                }`}
              >
                <div
                  onClick={() => handleToggleExpand(q.id)}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors gap-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg font-mono font-bold text-xs flex items-center justify-center border shrink-0 ${
                        isReady
                          ? "bg-violet-600 text-white border-violet-500"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      #{String(qIdx + 1).padStart(3, "0")}
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Question #{qIdx + 1}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {q.content_format === "text"
                            ? "Text Only"
                            : q.content_format === "image"
                            ? "Image Only"
                            : "Text + Image"}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            isReady
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                          }`}
                        >
                          {v.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-sm sm:max-w-xl">
                        {q.statement || (q.image_url ? "(Diagram Question)" : "(Missing Statement)")}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleDuplicate(q.id)}
                      title="Duplicate Question"
                      className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Copy size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteConfirmIndex(qIdx)}
                      title="Delete Question from batch"
                      className="p-1.5 rounded-lg hover:bg-rose-500/10 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleExpand(q.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      {q.isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {q.isExpanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-5 pb-5 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4"
                    >
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center justify-between">
                          <span>Question Statement *</span>
                          {!q.statement.trim() && (
                            <span className="text-rose-600 dark:text-rose-400 text-[10px] font-semibold">
                              Statement is required
                            </span>
                          )}
                        </label>
                        <textarea
                          value={q.statement}
                          onChange={(e) => handleUpdateStatement(q.id, e.target.value)}
                          placeholder="Enter question statement here..."
                          rows={3}
                          className="w-full resize-none p-3 text-xs bg-white dark:bg-[#0a101f] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 font-medium"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          <span>Options (Select 1 Correct) *</span>
                          <span className="text-slate-500 dark:text-slate-400 font-mono">
                            Correct: {q.correct_option || "None"}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {q.options.map((opt) => (
                            <div
                              key={opt.option_key}
                              onClick={() => handleSelectCorrect(q.id, opt.option_key)}
                              className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                                opt.is_correct
                                  ? "bg-violet-50 dark:bg-violet-500/15 border-violet-400 dark:border-violet-500/70"
                                  : "bg-slate-50 dark:bg-[#0a101f] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-lg text-[10px] font-bold flex items-center justify-center shrink-0 ${
                                  opt.is_correct
                                    ? "bg-violet-600 text-white"
                                    : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                }`}
                              >
                                {opt.option_key}
                              </span>
                              <input
                                type="text"
                                value={opt.option_text}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  handleUpdateOptionText(q.id, opt.option_key, e.target.value);
                                }}
                                placeholder={`Option ${opt.option_key}...`}
                                className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                              />
                              <div
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                                  opt.is_correct
                                    ? "bg-emerald-600 border-emerald-500 text-white"
                                    : "border-slate-300 dark:border-slate-600"
                                }`}
                              >
                                {opt.is_correct && <Check size={11} className="stroke-[3]" />}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                          Step-by-Step Explanation (Optional)
                        </label>
                        <textarea
                          value={q.explanation || ""}
                          onChange={(e) => handleUpdateExplanation(q.id, e.target.value)}
                          placeholder="Explain solution steps..."
                          rows={2}
                          className="w-full resize-none p-2.5 text-xs bg-white dark:bg-[#0a101f] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* Delete Confirmation Dialog */}
        {deleteConfirmIndex !== null && (
          <div className="fixed inset-0 bg-slate-950/60 dark:bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 max-w-sm w-full space-y-3 shadow-2xl">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Remove Question from Batch?
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                This question will be removed from your current import batch. It has not yet been saved to the database.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmIndex(null)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(deleteConfirmIndex)}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Delete Question
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Sticky Review Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 tabular-nums">
          <div className="text-xs text-slate-600 dark:text-slate-400 font-medium">
            <span>{totalCount} Questions</span>
            <span className="mx-1.5">•</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              {readyCount} Ready
            </span>
            {attentionCount > 0 && (
              <>
                <span className="mx-1.5">•</span>
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  {attentionCount} Incomplete
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              Cancel Import
            </button>
            <button
              type="button"
              onClick={handleFinalSubmit}
              disabled={isSubmitting || readyCount === 0}
              className="px-6 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Importing Questions...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 stroke-[2.5]" />
                  <span>Create {readyCount} Valid Questions</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STAGE 1: FILE SELECTION
  return (
    <div className="w-full text-slate-900 dark:text-slate-100 p-6 space-y-6 max-w-[1000px] mx-auto select-none">
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-violet-500/10 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <Upload className="w-4 h-4" />
          </div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
              Bulk Question Upload
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/25 text-[10px] font-mono font-semibold text-violet-700 dark:text-violet-300">
              CSV &amp; JSON
            </span>
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Upload question datasets in bulk with schema validation, taxonomy resolution, and live preview.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center p-8 rounded-2xl border-2 border-dashed transition-colors cursor-pointer min-h-[260px] text-center ${
            isDragging
              ? "border-violet-500 bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-200"
              : "border-slate-300 dark:border-slate-700 hover:border-violet-400 dark:hover:border-violet-500/60 bg-slate-50/70 dark:bg-slate-900/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,application/json,text/csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && processFile(e.target.files[0])}
          />

          <div className="w-14 h-14 rounded-2xl bg-violet-500/10 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center mb-3">
            <Upload className="w-7 h-7" />
          </div>

          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
            Drag and drop your CSV or JSON file here
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            or click to browse from your computer
          </p>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="mt-4 px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            <span>Choose File</span>
          </button>

          <span className="text-[11px] text-slate-400 font-mono mt-4">
            Supported formats: .csv, .json | Max 500 questions per file
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                Sample Templates
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Download structured templates pre-formatted with required columns and sample MCQ rows.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-white">
                    CSV Template (.csv)
                  </span>
                </div>
                <Download className="w-4 h-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-white dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5">
                  <FileCode className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-white">
                    JSON Template (.json)
                  </span>
                </div>
                <Download className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 space-y-2">
            <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <HelpCircle className="w-3 h-3 text-violet-600 dark:text-violet-400" />
              Template Guidelines
            </h5>
            <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1 font-medium">
              <li className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Follow the required column structure
              </li>
              <li className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Use a single correct option (A/B/C/D)
              </li>
              <li className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Supported question types: MCQ, Quiz
              </li>
              <li className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" /> Ensure subject, class, and difficulty match taxonomy
              </li>
            </ul>
          </div>
        </div>
      </div>

      {role === "admin" && (
        <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-900/60 transition-colors">
          <input
            type="checkbox"
            checked={autoApprove}
            onChange={(e) => setAutoApprove(e.target.checked)}
            className="w-4 h-4 rounded text-violet-600 focus:ring-violet-500 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 mt-0.5 cursor-pointer"
          />
          <div>
            <span className="text-xs font-bold text-slate-900 dark:text-white block">
              Auto-approve valid questions immediately
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
              Sets status to Approved for all valid questions after import.
            </span>
          </div>
        </label>
      )}

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
        >
          <Upload className="w-4 h-4" />
          <span>Import Questions</span>
        </button>
      </div>
    </div>
  );
}
