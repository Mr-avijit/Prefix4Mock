"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Upload,
  FileText,
  FileCode,
  Download,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
  RefreshCw,
  Check,
  Pencil,
  Trash2,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";
import { bulkCreateQuestions } from "@/lib/actions/question";
import QuestionRichText from "../QuestionRichText";

interface BulkQuestionUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess: () => void;
  metadata?: {
    languages?: Array<{ id: string; name: string; code: string }>;
    difficulties?: Array<{ id: string; name: string; code: string }>;
    classes?: Array<{ id: string; name: string; code: string }>;
    exams?: Array<{ id: string; name: string; code: string }>;
    subjects?: Array<{ id: string; name: string; code: string }>;
  };
  role?: "admin" | "expert";
}

interface ParsedOption {
  option_key: string;
  option_text: string;
  option_image_url?: string | null;
  is_correct: boolean;
}

interface ParsedQuestionRow {
  index: number;
  statement: string;
  image_url?: string;
  question_type: string;
  difficulty: string;
  language: string;
  class_name?: string;
  exam_name?: string;
  exam_category_name?: string;
  subject_name?: string;
  topic_name?: string;
  marks: number;
  negative_marks: number;
  options: ParsedOption[];
  correct_option: string;
  explanation?: string;
  session_type: string;
  audience: string;
  status: "valid" | "invalid" | "warning";
  errors: string[];
  warnings: string[];
  isDuplicate?: boolean;
}

interface ImportSummary {
  imported: number;
  duplicates: number;
  skippedInvalid: number;
  autoApproved: boolean;
}

// RFC-compliant CSV parser supporting quotes, commas, and newlines inside quoted values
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
        // Skip CR
      } else if (char === "\n") {
        currentRow.push(currentVal.trim());
        if (currentRow.some((col) => col !== "")) {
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
    if (currentRow.some((col) => col !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export default function BulkQuestionUploadModal({
  isOpen,
  onClose,
  onImportSuccess,
  metadata,
  role = "admin",
}: BulkQuestionUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedQuestionRow[]>([]);
  const [activeFilter, setActiveFilter] = useState<"all" | "valid" | "errors">("all");
  const [autoApprove, setAutoApprove] = useState(false);
  const [showAutoApproveConfirm, setShowAutoApproveConfirm] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<ParsedQuestionRow | null>(null);
  const [importResult, setImportResult] = useState<ImportSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showAutoApproveConfirm && !isImporting) {
          setShowAutoApproveConfirm(false);
        } else if (editingIndex !== null) {
          setEditingIndex(null);
          setEditDraft(null);
        } else if (!isImporting && !isParsing) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, showAutoApproveConfirm, editingIndex, isImporting, isParsing, onClose]);

  const validateItem = useCallback(
    (item: any, idx: number, seenStatements: Set<string>): ParsedQuestionRow => {
      const errors: string[] = [];
      const warnings: string[] = [];

      const statement = String(item.statement || item.question_text || "").trim();
      const itemImage = String(item.image_url || item.image || item.question_image || "").trim();
      if (!statement && !itemImage) {
        errors.push("Missing question statement or diagram image");
      }

      const normStatement = (statement || itemImage).toLowerCase().replace(/\s+/g, " ");
      let isDuplicate = false;
      if (normStatement) {
        if (seenStatements.has(normStatement)) {
          errors.push("Duplicate question statement detected within this file batch");
          isDuplicate = true;
        } else {
          seenStatements.add(normStatement);
        }
      }

      const rawType = String(item.question_type || "").toLowerCase().trim();
      const isTrueFalse = rawType === "true_false";
      const isMCQ = !isTrueFalse;

      let options: ParsedOption[] = [];
      if (Array.isArray(item.options) && item.options.length > 0) {
        options = item.options.map((o: any, oIdx: number) => ({
          option_key: String(o.option_key || String.fromCharCode(65 + oIdx)).toUpperCase().trim(),
          option_text: String(o.option_text || o.text || "").trim(),
          option_image_url: o.option_image_url || o.image_url || o.image || null,
          is_correct: Boolean(o.is_correct || o.correct),
        }));
      } else {
        const keys = ["A", "B", "C", "D", "E", "F"];
        const correctKey = String(item.correct_option || item.correct_answer || item.answer || "")
          .toUpperCase()
          .trim();
        keys.forEach((k) => {
          const optVal =
            item[`option_${k.toLowerCase()}`] ||
            item[`option${k}`] ||
            item[`opt_${k.toLowerCase()}`];
          const optImg =
            item[`option_${k.toLowerCase()}_image`] ||
            item[`option${k}_image`] ||
            item[`option_${k.toLowerCase()}_image_url`] ||
            item[`opt_${k.toLowerCase()}_image`];
          if (
            (optVal !== undefined && optVal !== null && String(optVal).trim() !== "") ||
            optImg ||
            ["A", "B", "C", "D"].includes(k)
          ) {
            options.push({
              option_key: k,
              option_text: optVal ? String(optVal).trim() : "",
              option_image_url: optImg ? String(optImg).trim() : null,
              is_correct: correctKey === k,
            });
          }
        });
      }

      const correctKeyRaw = String(item.correct_option || item.correct_answer || item.answer || "")
        .toUpperCase()
        .trim();
      if (correctKeyRaw) {
        const correctKeys = correctKeyRaw
          .split(/[,;\s]+/)
          .map((k) => k.trim())
          .filter(Boolean);
        options.forEach((opt) => {
          opt.is_correct = correctKeys.includes(opt.option_key);
        });
      }

      if (isMCQ) {
        if (options.length !== 4) {
          errors.push(
            `MCQ requires exactly 4 options (Option A, Option B, Option C, Option D). Found ${options.length} options.`
          );
        } else {
          const validKeys = ["A", "B", "C", "D"];
          options.forEach((o, oIdx) => {
            o.option_key = validKeys[oIdx];
            if (!o.option_text?.trim() && !o.option_image_url?.trim()) {
              errors.push(`Option ${o.option_key} requires text or an image.`);
            }
          });

          const correctOptions = options.filter((o) => o.is_correct);
          if (correctOptions.length === 0) {
            errors.push("No valid correct option specified (must be A, B, C, or D)");
          } else if (rawType === "single_choice" || (!rawType && correctOptions.length === 1)) {
            if (correctOptions.length > 1) {
              errors.push(
                `Single choice MCQ cannot have multiple correct options (${correctOptions
                  .map((o) => o.option_key)
                  .join(", ")})`
              );
            }
          }
        }
      } else if (isTrueFalse) {
        if (options.length !== 2) {
          errors.push(
            `True/False question requires exactly 2 options (Option A, Option B). Found ${options.length} options.`
          );
        } else {
          options.forEach((o) => {
            if (!o.option_text?.trim() && !o.option_image_url?.trim()) {
              errors.push(`Option ${o.option_key} requires text or an image.`);
            }
          });
          const correctOptions = options.filter((o) => o.is_correct);
          if (correctOptions.length !== 1) {
            errors.push("True/False question must have exactly one correct option (A or B)");
          }
        }
      } else {
        if (options.length < 2) {
          errors.push("Must have at least 2 options");
        }
        if (!options.some((o) => o.is_correct)) {
          errors.push("No correct option specified");
        }
      }

      const difficulty = String(item.difficulty || item.difficulty_name || "Medium").trim();
      const language = String(item.language || item.language_name || "English").trim();
      const className = String(item.class_name || item.class || "").trim();
      const examName = String(item.exam_name || item.exam || "").trim();
      const examCategoryName = String(item.exam_category_name || item.exam_category || "").trim();
      const subjectName = String(item.subject_name || item.subject || "").trim();
      const topicName = String(item.topic_name || item.topic || "").trim();

      if (metadata?.difficulties && metadata.difficulties.length > 0) {
        const match = metadata.difficulties.find(
          (d) =>
            d.name.toLowerCase() === difficulty.toLowerCase() ||
            d.code.toLowerCase() === difficulty.toLowerCase()
        );
        if (!match) {
          warnings.push(`Difficulty '${difficulty}' will default to Medium`);
        }
      }

      if (metadata?.subjects && metadata.subjects.length > 0 && subjectName) {
        const match = metadata.subjects.find(
          (s) =>
            s.name.toLowerCase() === subjectName.toLowerCase() ||
            s.code.toLowerCase() === subjectName.toLowerCase()
        );
        if (!match) {
          warnings.push(`Unknown subject '${subjectName}' (taxonomy link will be skipped)`);
        }
      }

      const marks = Number(item.marks) > 0 ? Number(item.marks) : 1.0;
      const negativeMarks = Number(item.negative_marks) >= 0 ? Number(item.negative_marks) : 0.0;
      const questionType = String(
        item.question_type ||
          (options.filter((o) => o.is_correct).length > 1 ? "multiple_choice" : "single_choice")
      ).trim();
      const sessionType = item.session_type === "mock" ? "mock" : "quiz";
      const audience = item.audience === "aspirant" || examName || examCategoryName ? "aspirant" : "student";

      const status: "valid" | "invalid" | "warning" =
        errors.length > 0 ? "invalid" : warnings.length > 0 ? "warning" : "valid";

      return {
        index: idx + 1,
        statement,
        image_url: itemImage || undefined,
        question_type: questionType,
        difficulty,
        language,
        class_name: className || undefined,
        exam_name: examName || undefined,
        exam_category_name: examCategoryName || undefined,
        subject_name: subjectName || undefined,
        topic_name: topicName || undefined,
        marks,
        negative_marks: negativeMarks,
        options,
        correct_option:
          options
            .filter((o) => o.is_correct)
            .map((o) => o.option_key)
            .join(", ") || correctKeyRaw,
        explanation: item.explanation ? String(item.explanation).trim() : undefined,
        session_type: sessionType,
        audience,
        status,
        errors,
        warnings,
        isDuplicate,
      };
    },
    [metadata]
  );

  const revalidateAllRows = useCallback(
    (rows: ParsedQuestionRow[]): ParsedQuestionRow[] => {
      const seen = new Set<string>();
      return rows.map((row, idx) => validateItem(row, idx, seen));
    },
    [validateItem]
  );

  if (!isOpen) return null;

  const resetModalState = () => {
    setFile(null);
    setParsedRows([]);
    setActiveFilter("all");
    setEditingIndex(null);
    setEditDraft(null);
    setImportResult(null);
    setProgressPercent(0);
    setProgressLabel("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // 1. TEMPLATE DOWNLOAD HELPERS
  const handleDownloadCsvTemplate = () => {
    const headers = [
      "statement",
      "option_a",
      "option_b",
      "option_c",
      "option_d",
      "correct_option",
      "question_type",
      "difficulty",
      "language",
      "class_name",
      "exam_name",
      "subject_name",
      "marks",
      "negative_marks",
      "session_type",
      "audience",
      "explanation",
    ].join(",");

    const row1 = [
      `"What is the SI unit of electric force?"`,
      `"Newton"`,
      `"Joule"`,
      `"Watt"`,
      `"Pascal"`,
      `"A"`,
      `"single_choice"`,
      `"Easy"`,
      `"English"`,
      `"Class 10"`,
      `""`,
      `"Physics"`,
      `"1.0"`,
      `"0.25"`,
      `"quiz"`,
      `"student"`,
      `"Force is measured in Newtons (N)."`,
    ].join(",");

    const row2 = [
      `"Which of the following is a noble gas?"`,
      `"Oxygen"`,
      `"Argon"`,
      `"Nitrogen"`,
      `"Hydrogen"`,
      `"B"`,
      `"single_choice"`,
      `"Medium"`,
      `"English"`,
      `""`,
      `"JEE Main"`,
      `"Chemistry"`,
      `"2.0"`,
      `"0.5"`,
      `"mock"`,
      `"aspirant"`,
      `"Argon has a stable octet and is chemically inert."`,
    ].join(",");

    const csvContent = `${headers}\n${row1}\n${row2}`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `prefix4mock_question_template.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("CSV template downloaded.");
  };

  const handleDownloadJsonTemplate = () => {
    const jsonSample = [
      {
        statement: "What is the SI unit of electric force?",
        question_type: "single_choice",
        difficulty: "Easy",
        language: "English",
        class_name: "Class 10",
        subject_name: "Physics",
        marks: 1.0,
        negative_marks: 0.25,
        session_type: "quiz",
        audience: "student",
        explanation: "Force is measured in Newtons (N).",
        options: [
          { option_key: "A", option_text: "Newton", is_correct: true },
          { option_key: "B", option_text: "Joule", is_correct: false },
          { option_key: "C", option_text: "Watt", is_correct: false },
          { option_key: "D", option_text: "Pascal", is_correct: false },
        ],
      },
      {
        statement: "Which of the following is a noble gas?",
        question_type: "single_choice",
        difficulty: "Medium",
        language: "English",
        exam_name: "JEE Main",
        subject_name: "Chemistry",
        marks: 2.0,
        negative_marks: 0.5,
        session_type: "mock",
        audience: "aspirant",
        explanation: "Argon has a stable octet and is chemically inert.",
        options: [
          { option_key: "A", option_text: "Oxygen", is_correct: false },
          { option_key: "B", option_text: "Argon", is_correct: true },
          { option_key: "C", option_text: "Nitrogen", is_correct: false },
          { option_key: "D", option_text: "Hydrogen", is_correct: false },
        ],
      },
    ];

    const jsonContent = JSON.stringify(jsonSample, null, 2);
    const blob = new Blob([jsonContent], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `prefix4mock_question_template.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("JSON template downloaded.");
  };

  // 2. FILE PARSING HANDLER
  const handleFileProcess = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsParsing(true);
    setParsedRows([]);
    setEditingIndex(null);
    setEditDraft(null);
    setImportResult(null);
    setProgressPercent(20);
    setProgressLabel("Reading upload file...");

    try {
      const fileText = await selectedFile.text();
      setProgressPercent(55);
      setProgressLabel("Parsing rows and schema columns...");

      const seenStatements = new Set<string>();
      let rowsToValidate: any[] = [];

      if (selectedFile.name.endsWith(".json")) {
        const parsed = JSON.parse(fileText);
        if (Array.isArray(parsed)) {
          rowsToValidate = parsed;
        } else if (parsed.questions && Array.isArray(parsed.questions)) {
          rowsToValidate = parsed.questions;
        } else {
          toast.error("Invalid JSON format. Expected an array of question objects.");
          setIsParsing(false);
          setProgressPercent(0);
          return;
        }
      } else if (selectedFile.name.endsWith(".csv") || selectedFile.type === "text/csv") {
        const csvGrid = parseCSV(fileText);
        if (csvGrid.length < 2) {
          toast.error("CSV file must have a header row and at least one data row.");
          setIsParsing(false);
          setProgressPercent(0);
          return;
        }

        const headers = csvGrid[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ""));
        for (let i = 1; i < csvGrid.length; i++) {
          const rowVals = csvGrid[i];
          const rowObj: any = {};
          headers.forEach((h, hIdx) => {
            rowObj[h] = rowVals[hIdx] ?? "";
          });
          rowsToValidate.push(rowObj);
        }
      } else {
        toast.error("Unsupported file type. Please upload a .csv or .json file.");
        setIsParsing(false);
        setProgressPercent(0);
        return;
      }

      setProgressPercent(85);
      setProgressLabel("Validating options, taxonomy, and duplicates...");

      const results = rowsToValidate.map((item, idx) => validateItem(item, idx, seenStatements));
      setParsedRows(results);
      setProgressPercent(100);
      setProgressLabel("Ready to review and import");

      const validCountLocal = results.filter(
        (r) => r.status === "valid" || r.status === "warning"
      ).length;
      const errorCountLocal = results.filter((r) => r.status === "invalid").length;
      toast.success(
        `Parsed ${results.length} questions (${validCountLocal} valid, ${errorCountLocal} errors).`
      );
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to parse file.");
      setProgressPercent(0);
      setProgressLabel("");
    } finally {
      setIsParsing(false);
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  // 3. INLINE ROW EDITING & DELETION
  const handleStartEdit = (row: ParsedQuestionRow) => {
    setEditingIndex(row.index);
    setEditDraft({
      ...row,
      options: row.options.map((opt) => ({ ...opt })),
    });
  };

  const handleSaveEdit = () => {
    if (!editDraft || editingIndex === null) return;
    const updatedRows = parsedRows.map((r) => (r.index === editingIndex ? editDraft : r));
    const revalidated = revalidateAllRows(updatedRows);
    setParsedRows(revalidated);
    setEditingIndex(null);
    setEditDraft(null);
    toast.success(`Row #${editingIndex} updated & re-validated.`);
  };

  const handleDeleteRow = (rowIndex: number) => {
    const remaining = parsedRows.filter((r) => r.index !== rowIndex);
    const revalidated = revalidateAllRows(remaining);
    setParsedRows(revalidated);
    if (editingIndex === rowIndex) {
      setEditingIndex(null);
      setEditDraft(null);
    }
    toast.success("Row removed from import batch.");
  };

  // 4. IMPORT EXECUTION
  const handleImportClick = () => {
    const validQuestions = parsedRows.filter((r) => r.status === "valid" || r.status === "warning");
    if (validQuestions.length === 0) {
      toast.error("No valid questions to import.");
      return;
    }

    if (autoApprove && role === "admin") {
      setShowAutoApproveConfirm(true);
      return;
    }

    executeImport();
  };

  const executeImport = async () => {
    setShowAutoApproveConfirm(false);
    const validQuestions = parsedRows.filter((r) => r.status === "valid" || r.status === "warning");
    if (validQuestions.length === 0) {
      toast.error("No valid questions to import.");
      return;
    }

    setIsImporting(true);
    setProgressPercent(30);
    setProgressLabel(`Uploading ${validQuestions.length} validated questions...`);

    const ticker = window.setInterval(() => {
      setProgressPercent((prev) => (prev < 88 ? prev + 12 : prev));
    }, 300);

    try {
      const payloadQuestions = validQuestions.map((q) => ({
        statement: q.statement,
        image_url: q.image_url,
        question_type: q.question_type,
        difficulty: q.difficulty,
        language: q.language,
        class_name: q.class_name,
        exam_name: q.exam_name,
        exam_category_name: q.exam_category_name,
        subject_name: q.subject_name,
        topic_name: q.topic_name,
        marks: q.marks,
        negative_marks: q.negative_marks,
        session_type: q.session_type,
        audience: q.audience,
        explanation: q.explanation,
        options: q.options,
      }));

      const res = await bulkCreateQuestions({
        questions: payloadQuestions,
        autoApprove: autoApprove && role === "admin",
        source: "bulk_upload",
      });

      window.clearInterval(ticker);

      if (res.success) {
        setProgressPercent(100);
        setProgressLabel("Import complete");
        const totalImported = res.imported ?? validQuestions.length;
        const totalSkipped = res.skipped ?? parsedRows.length - totalImported;
        const dupes = res.duplicates ?? 0;

        setImportResult({
          imported: totalImported,
          duplicates: dupes,
          skippedInvalid: Math.max(0, totalSkipped - dupes),
          autoApproved: autoApprove && role === "admin",
        });

        toast.success(
          `Imported ${totalImported} question${totalImported === 1 ? "" : "s"} successfully.`
        );
        onImportSuccess();
      } else {
        setProgressPercent(0);
        setProgressLabel("");
        toast.error(res.error || "Bulk import failed.");
      }
    } catch (err: any) {
      window.clearInterval(ticker);
      setProgressPercent(0);
      setProgressLabel("");
      console.error(err);
      toast.error(err.message || "Failed to execute bulk import.");
    } finally {
      setIsImporting(false);
    }
  };

  // Counts for summary bar
  const totalCount = parsedRows.length;
  const validCount = parsedRows.filter((r) => r.status === "valid" || r.status === "warning").length;
  const invalidCount = parsedRows.filter((r) => r.status === "invalid").length;
  const duplicateCount = parsedRows.filter((r) => r.isDuplicate).length;

  const filteredRows = parsedRows.filter((r) => {
    if (activeFilter === "valid") return r.status === "valid" || r.status === "warning";
    if (activeFilter === "errors") return r.status === "invalid";
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-upload-modal-title"
    >
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="bulk-upload-modal-title"
                className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap"
              >
                Bulk Question Upload
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/20">
                  CSV &amp; JSON
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Upload, validate, edit inline rows, resolve errors, and import questions cleanly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk upload modal"
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {importResult ? (
            /* Upload Completion State */
            <div className="max-w-lg mx-auto py-8 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Bulk Import Completed
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your batch was processed against the Question Bank database and taxonomy catalog.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 text-left">
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                  <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    Imported
                  </div>
                  <div className="text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200 mt-0.5">
                    {importResult.imported}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                  <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    Duplicates Skipped
                  </div>
                  <div className="text-xl font-bold tabular-nums text-amber-800 dark:text-amber-200 mt-0.5">
                    {importResult.duplicates}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Status Assigned
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1.5">
                    {importResult.autoApproved ? "Approved" : "Pending Review"}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetModalState}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Upload Another File
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer"
                >
                  Done &amp; Return to Bank
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Dropzone & Templates Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* File Dropzone */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`lg:col-span-2 border-2 border-dashed rounded-xl p-6 text-center flex flex-col items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                    isDragging
                      ? "border-violet-500 bg-violet-50 dark:bg-violet-500/10"
                      : "border-slate-300 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 hover:border-slate-400 dark:hover:border-slate-600 hover:bg-slate-100/70 dark:hover:bg-slate-900/60"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleFileProcess(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />

                  <div className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                    {isParsing ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : file ? (
                      <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>

                  {file ? (
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {file.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {(file.size / 1024).toFixed(1)} KB • Click or drop a new file to replace
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Drag and drop your CSV or JSON file here
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        or click to browse from your computer (max 500 questions per batch)
                      </p>
                    </div>
                  )}
                </div>

                {/* Template Download Panel */}
                <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      Sample Templates
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                      Download structured templates pre-formatted with all required columns and sample MCQ rows.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={handleDownloadCsvTemplate}
                      className="w-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        CSV Template (.csv)
                      </span>
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadJsonTemplate}
                      className="w-full bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <FileCode className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        JSON Template (.json)
                      </span>
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Multi-stage Progress Bar */}
              {(isParsing || isImporting) && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-violet-600 dark:text-violet-400" />
                      {progressLabel}
                    </span>
                    <span className="font-semibold tabular-nums text-violet-600 dark:text-violet-400">
                      {progressPercent}%
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPercent}
                    className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                  >
                    <div
                      className="h-full bg-violet-600 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Validation Summary Bar & Inline Table */}
              {parsedRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 rounded-xl">
                    {/* Metric counters */}
                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold tabular-nums">
                      <div className="text-slate-600 dark:text-slate-300">
                        Total:{" "}
                        <span className="font-bold text-slate-900 dark:text-white">{totalCount}</span>
                      </div>
                      <div className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Valid: <span className="font-bold">{validCount}</span>
                      </div>
                      {invalidCount > 0 && (
                        <div className="text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" />
                          Invalid: <span className="font-bold">{invalidCount}</span>
                        </div>
                      )}
                      {duplicateCount > 0 && (
                        <div className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Duplicates: <span className="font-bold">{duplicateCount}</span>
                        </div>
                      )}
                    </div>

                    {/* Filter tabs */}
                    <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700/50 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => setActiveFilter("all")}
                        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                          activeFilter === "all"
                            ? "bg-violet-600 text-white font-semibold"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        All ({totalCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveFilter("valid")}
                        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                          activeFilter === "valid"
                            ? "bg-emerald-600 text-white font-semibold"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        Valid ({validCount})
                      </button>
                      {invalidCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveFilter("errors")}
                          className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                            activeFilter === "errors"
                              ? "bg-rose-600 text-white font-semibold"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          Errors ({invalidCount})
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Preview Table */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900/30">
                    <div className="max-h-[340px] overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-[#0a1020] text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-200 dark:border-slate-800 z-10">
                          <tr>
                            <th className="py-2.5 px-3 w-12 text-center">#</th>
                            <th className="py-2.5 px-3 w-24">Status</th>
                            <th className="py-2.5 px-3 min-w-[240px]">Question Statement</th>
                            <th className="py-2.5 px-3 min-w-[160px]">Options &amp; Answer</th>
                            <th className="py-2.5 px-3 w-28">Taxonomy</th>
                            <th className="py-2.5 px-3 min-w-[160px]">Validation Notes</th>
                            <th className="py-2.5 px-3 w-24 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60 font-medium">
                          {filteredRows.map((row) => (
                            <React.Fragment key={row.index}>
                              <tr
                                className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                                  row.status === "invalid"
                                    ? "bg-rose-50/70 dark:bg-rose-500/5"
                                    : ""
                                }`}
                              >
                                <td className="py-2.5 px-3 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px] tabular-nums">
                                  {row.index}
                                </td>
                                <td className="py-2.5 px-3">
                                  {row.status === "valid" ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                                      <Check className="w-3 h-3" /> Valid
                                    </span>
                                  ) : row.status === "warning" ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                      <AlertTriangle className="w-3 h-3" /> Warning
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                                      <XCircle className="w-3 h-3" /> Invalid
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="line-clamp-2 text-slate-800 dark:text-slate-200 font-normal">
                                    {row.statement ? (
                                      <QuestionRichText text={row.statement} />
                                    ) : row.image_url ? (
                                      <span className="text-violet-600 dark:text-violet-400 font-mono text-[11px] font-semibold">
                                        [Image Statement]
                                      </span>
                                    ) : (
                                      <span className="text-rose-600 dark:text-rose-400 italic font-semibold">
                                        (Empty Statement)
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="space-y-0.5 text-[11px]">
                                    <div className="text-slate-500 dark:text-slate-400 font-mono">
                                      Correct:{" "}
                                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                        {row.correct_option || "None"}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 truncate max-w-[160px]">
                                      {row.options
                                        .map(
                                          (o) =>
                                            `${o.option_key}: ${
                                              o.option_text || (o.option_image_url ? "[Image]" : "")
                                            }`
                                        )
                                        .join(" | ")}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-400">
                                  <div>
                                    {row.difficulty} • {row.language}
                                  </div>
                                  <div className="text-slate-500 text-[10px] truncate max-w-[120px]">
                                    {row.subject_name || row.class_name || row.exam_name || "General"}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-[11px]">
                                  {row.errors.length > 0 ? (
                                    <ul className="text-rose-600 dark:text-rose-400 space-y-0.5 list-disc list-inside">
                                      {row.errors.map((e, eIdx) => (
                                        <li key={eIdx}>{e}</li>
                                      ))}
                                    </ul>
                                  ) : row.warnings.length > 0 ? (
                                    <ul className="text-amber-600 dark:text-amber-400 space-y-0.5 list-disc list-inside">
                                      {row.warnings.map((w, wIdx) => (
                                        <li key={wIdx}>{w}</li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <span className="text-emerald-600 dark:text-emerald-400 text-[10px]">
                                      All fields verified
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEdit(row)}
                                      title={`Edit row ${row.index}`}
                                      aria-label={`Edit row ${row.index}`}
                                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-500/10 transition-colors cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteRow(row.index)}
                                      title={`Delete row ${row.index}`}
                                      aria-label={`Delete row ${row.index}`}
                                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>

                              {/* Inline Row Editor */}
                              {editingIndex === row.index && editDraft && (
                                <tr className="bg-slate-50 dark:bg-[#0a1020]">
                                  <td colSpan={7} className="p-4 border-y border-violet-500/30">
                                    <div className="space-y-3">
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-violet-700 dark:text-violet-300">
                                          Editing Row #{row.index}
                                        </span>
                                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                          Changes automatically re-validate against upload rules
                                        </span>
                                      </div>

                                      <div>
                                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                          Question Statement
                                        </label>
                                        <textarea
                                          rows={2}
                                          value={editDraft.statement}
                                          onChange={(e) =>
                                            setEditDraft({ ...editDraft, statement: e.target.value })
                                          }
                                          className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                                        />
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                        {editDraft.options.map((opt, oIdx) => (
                                          <div key={opt.option_key} className="space-y-1">
                                            <div className="flex items-center justify-between">
                                              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                                Option {opt.option_key}
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  const nextOpts = editDraft.options.map((o, idx) =>
                                                    editDraft.question_type === "multiple_choice"
                                                      ? idx === oIdx
                                                        ? { ...o, is_correct: !o.is_correct }
                                                        : o
                                                      : { ...o, is_correct: idx === oIdx }
                                                  );
                                                  setEditDraft({
                                                    ...editDraft,
                                                    options: nextOpts,
                                                    correct_option: nextOpts
                                                      .filter((o) => o.is_correct)
                                                      .map((o) => o.option_key)
                                                      .join(", "),
                                                  });
                                                }}
                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                                                  opt.is_correct
                                                    ? "bg-emerald-600 text-white"
                                                    : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                                }`}
                                              >
                                                {opt.is_correct ? "Correct" : "Set Correct"}
                                              </button>
                                            </div>
                                            <input
                                              type="text"
                                              value={opt.option_text}
                                              onChange={(e) => {
                                                const nextOpts = editDraft.options.map((o, idx) =>
                                                  idx === oIdx ? { ...o, option_text: e.target.value } : o
                                                );
                                                setEditDraft({ ...editDraft, options: nextOpts });
                                              }}
                                              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                                            />
                                          </div>
                                        ))}
                                      </div>

                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <div>
                                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            Difficulty
                                          </label>
                                          <select
                                            value={editDraft.difficulty}
                                            onChange={(e) =>
                                              setEditDraft({ ...editDraft, difficulty: e.target.value })
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                                          >
                                            <option value="Easy">Easy</option>
                                            <option value="Medium">Medium</option>
                                            <option value="Hard">Hard</option>
                                          </select>
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            Subject
                                          </label>
                                          <input
                                            type="text"
                                            value={editDraft.subject_name || ""}
                                            onChange={(e) =>
                                              setEditDraft({
                                                ...editDraft,
                                                subject_name: e.target.value || undefined,
                                              })
                                            }
                                            placeholder="e.g. Physics"
                                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                                          />
                                        </div>
                                        <div>
                                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                            Explanation (optional)
                                          </label>
                                          <input
                                            type="text"
                                            value={editDraft.explanation || ""}
                                            onChange={(e) =>
                                              setEditDraft({
                                                ...editDraft,
                                                explanation: e.target.value || undefined,
                                              })
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                                          />
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-end gap-2 pt-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingIndex(null);
                                            setEditDraft(null);
                                          }}
                                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                        <button
                                          type="button"
                                          onClick={handleSaveEdit}
                                          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer flex items-center gap-1"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                          Apply Changes
                                        </button>
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {!importResult && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0">
            {role === "admin" ? (
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoApprove}
                  onChange={(e) => setAutoApprove(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-violet-600 focus:ring-violet-500 cursor-pointer"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                  Auto-approve valid questions immediately{" "}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    (Sets status to Approved)
                  </span>
                </span>
              </label>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Imported questions will be saved with status{" "}
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  Pending Review
                </span>
                .
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleImportClick}
                disabled={isImporting || validCount === 0}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImporting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Importing Questions...
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    Import {validCount} Valid Question{validCount === 1 ? "" : "s"}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Auto-Approval */}
      {showAutoApproveConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 dark:bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-white dark:bg-[#0f172a] border border-amber-300 dark:border-amber-500/30 rounded-2xl p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirm Immediate Auto-Approval
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Live Question Bank Publishing
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              You are about to import{" "}
              <strong className="text-amber-600 dark:text-amber-400">
                {validCount} valid question{validCount === 1 ? "" : "s"}
              </strong>{" "}
              directly as{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">Approved</strong> without
              peer review. These questions will become immediately live in the Question Bank and
              available for exam sessions.
            </p>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/20 rounded-xl text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Administrative Safety Policy
              </div>
              <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-normal">
                If you prefer the standard workflow where questions are vetted before going live,
                cancel and uncheck the auto-approve option to import as{" "}
                <span className="text-amber-700 dark:text-amber-300 font-medium">
                  Pending Review
                </span>
                .
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAutoApproveConfirm(false)}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeImport}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirm &amp; Auto-Approve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
