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
  HelpCircle,
  RefreshCw,
  Check,
  ChevronRight,
  Filter
} from "lucide-react";
import toast from "react-hot-toast";
import { bulkCreateQuestions } from "@/lib/actions/question";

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

interface ParsedQuestionRow {
  index: number;
  statement: string;
  image_url?: string;
  question_type: string;
  difficulty: string;
  language: string;
  class_name?: string;
  exam_name?: string;
  subject_name?: string;
  marks: number;
  negative_marks: number;
  options: Array<{ option_key: string; option_text: string; option_image_url?: string | null; is_correct: boolean }>;
  correct_option: string;
  explanation?: string;
  session_type: string;
  audience: string;
  status: "valid" | "invalid" | "warning";
  errors: string[];
  warnings: string[];
  isDuplicate?: boolean;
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
          i++; // Skip escaped quote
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

export default function BulkQuestionUploadModal({
  isOpen,
  onClose,
  onImportSuccess,
  metadata,
  role = "admin"
}: BulkQuestionUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parsedRows, setParsedRows] = useState<ParsedQuestionRow[]>([]);
  const [activeFilter, setActiveFilter] = useState<"all" | "valid" | "errors">("all");
  const [autoApprove, setAutoApprove] = useState(false);
  const [showAutoApproveConfirm, setShowAutoApproveConfirm] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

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
      "explanation"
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
      `"Force is measured in Newtons (N)."`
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
      `"Argon has a stable octet and is chemically inert."`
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
          { option_key: "D", option_text: "Pascal", is_correct: false }
        ]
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
          { option_key: "D", option_text: "Hydrogen", is_correct: false }
        ]
      }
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

  // 2. VALIDATION ENGINE
  const validateItem = (
    item: any,
    idx: number,
    seenStatements: Set<string>
  ): ParsedQuestionRow => {
    const errors: string[] = [];
    const warnings: string[] = [];

    const statement = String(item.statement || item.question_text || "").trim();
    const itemImage = String(item.image_url || item.image || item.question_image || "").trim();
    if (!statement && !itemImage) {
      errors.push("Missing question statement or diagram image");
    }

    // Duplicate detection in file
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

    // Determine question type
    const rawType = String(item.question_type || "").toLowerCase().trim();
    const isTrueFalse = rawType === "true_false";
    const isMCQ = !isTrueFalse; // single_choice, multiple_choice, mcq, passage, image_based, or default

    // Options extraction
    let options: Array<{ option_key: string; option_text: string; option_image_url?: string | null; is_correct: boolean }> = [];
    if (Array.isArray(item.options) && item.options.length > 0) {
      options = item.options.map((o: any, oIdx: number) => ({
        option_key: String(o.option_key || String.fromCharCode(65 + oIdx)).toUpperCase().trim(),
        option_text: String(o.option_text || o.text || "").trim(),
        option_image_url: o.option_image_url || o.image_url || o.image || null,
        is_correct: Boolean(o.is_correct || o.correct)
      }));
    } else {
      const keys = ["A", "B", "C", "D", "E", "F"];
      const correctKey = String(item.correct_option || item.correct_answer || item.answer || "").toUpperCase().trim();
      keys.forEach(k => {
        const optVal = item[`option_${k.toLowerCase()}`] || item[`option${k}`] || item[`opt_${k.toLowerCase()}`];
        const optImg = item[`option_${k.toLowerCase()}_image`] || item[`option${k}_image`] || item[`option_${k.toLowerCase()}_image_url`] || item[`opt_${k.toLowerCase()}_image`];
        if ((optVal !== undefined && optVal !== null && String(optVal).trim() !== "") || optImg || ["A", "B", "C", "D"].includes(k)) {
          options.push({
            option_key: k,
            option_text: optVal ? String(optVal).trim() : "",
            option_image_url: optImg ? String(optImg).trim() : null,
            is_correct: correctKey === k
          });
        }
      });
    }

    // Correct option key(s)
    const correctKeyRaw = String(item.correct_option || item.correct_answer || item.answer || "").toUpperCase().trim();
    if (correctKeyRaw) {
      const correctKeys = correctKeyRaw.split(/[,;\s]+/).map(k => k.trim()).filter(Boolean);
      options.forEach(opt => {
        if (correctKeys.includes(opt.option_key)) {
          opt.is_correct = true;
        }
      });
    }

    // Strict validation per question type:
    if (isMCQ) {
      if (options.length !== 4) {
        errors.push(`MCQ requires exactly 4 options (Option A, Option B, Option C, Option D). Found ${options.length} options.`);
      } else {
        const validKeys = ["A", "B", "C", "D"];
        options.forEach((o, idx) => {
          o.option_key = validKeys[idx];
          if (!o.option_text?.trim() && !o.option_image_url?.trim()) {
            errors.push(`Option ${o.option_key} requires text or an image.`);
          }
        });

        const correctOptions = options.filter(o => o.is_correct);
        if (correctOptions.length === 0) {
          errors.push("No valid correct option specified (must be A, B, C, or D)");
        } else if (rawType === "single_choice" || (!rawType && correctOptions.length === 1)) {
          if (correctOptions.length > 1) {
            errors.push(`Single choice MCQ cannot have multiple correct options (${correctOptions.map(o => o.option_key).join(", ")})`);
          }
        }
      }
    } else if (isTrueFalse) {
      if (options.length !== 2) {
        errors.push(`True/False question requires exactly 2 options (Option A, Option B). Found ${options.length} options.`);
      } else {
        options.forEach(o => {
          if (!o.option_text?.trim() && !o.option_image_url?.trim()) {
            errors.push(`Option ${o.option_key} requires text or an image.`);
          }
        });
        const correctOptions = options.filter(o => o.is_correct);
        if (correctOptions.length !== 1) {
          errors.push("True/False question must have exactly one correct option (A or B)");
        }
      }
    } else {
      if (options.length < 2) {
        errors.push("Must have at least 2 options");
      }
      if (!options.some(o => o.is_correct)) {
        errors.push("No correct option specified");
      }
    }

    // Taxonomy checks (warnings if non-blocking)
    const difficulty = String(item.difficulty || item.difficulty_name || "Medium").trim();
    const language = String(item.language || item.language_name || "English").trim();
    const className = String(item.class_name || item.class || "").trim();
    const examName = String(item.exam_name || item.exam || "").trim();
    const subjectName = String(item.subject_name || item.subject || "").trim();

    if (metadata?.difficulties && metadata.difficulties.length > 0) {
      const match = metadata.difficulties.find(
        d => d.name.toLowerCase() === difficulty.toLowerCase() || d.code.toLowerCase() === difficulty.toLowerCase()
      );
      if (!match) {
        warnings.push(`Difficulty '${difficulty}' will default to Medium`);
      }
    }

    if (metadata?.subjects && metadata.subjects.length > 0 && subjectName) {
      const match = metadata.subjects.find(
        s => s.name.toLowerCase() === subjectName.toLowerCase() || s.code.toLowerCase() === subjectName.toLowerCase()
      );
      if (!match) {
        warnings.push(`Unknown subject '${subjectName}' (taxonomy link will be skipped)`);
      }
    }

    const marks = Number(item.marks) > 0 ? Number(item.marks) : 1.0;
    const negativeMarks = Number(item.negative_marks) >= 0 ? Number(item.negative_marks) : 0.0;
    const questionType = String(item.question_type || (options.filter(o => o.is_correct).length > 1 ? "multiple_choice" : "single_choice")).trim();
    const sessionType = item.session_type === "mock" ? "mock" : "quiz";
    const audience = item.audience === "aspirant" || examName ? "aspirant" : "student";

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
      subject_name: subjectName || undefined,
      marks,
      negative_marks: negativeMarks,
      options,
      correct_option: options.filter(o => o.is_correct).map(o => o.option_key).join(", ") || correctKeyRaw,
      explanation: item.explanation ? String(item.explanation).trim() : undefined,
      session_type: sessionType,
      audience,
      status,
      errors,
      warnings,
      isDuplicate
    };
  };

  // 3. FILE PARSING HANDLER
  const handleFileProcess = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsParsing(true);
    setParsedRows([]);

    try {
      const fileText = await selectedFile.text();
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
          return;
        }
      } else if (selectedFile.name.endsWith(".csv") || selectedFile.type === "text/csv") {
        const csvGrid = parseCSV(fileText);
        if (csvGrid.length < 2) {
          toast.error("CSV file must have a header row and at least one data row.");
          setIsParsing(false);
          return;
        }

        const headers = csvGrid[0].map(h => h.toLowerCase().replace(/[^a-z0-9_]/g, ""));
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
        return;
      }

      const results = rowsToValidate.map((item, idx) => validateItem(item, idx, seenStatements));
      setParsedRows(results);

      const validCount = results.filter(r => r.status === "valid" || r.status === "warning").length;
      const errorCount = results.filter(r => r.status === "invalid").length;
      toast.success(`Parsed ${results.length} questions (${validCount} valid, ${errorCount} errors).`);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to parse file.");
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

  // 4. IMPORT EXECUTION
  const handleImportClick = () => {
    const validQuestions = parsedRows.filter(r => r.status === "valid" || r.status === "warning");
    if (validQuestions.length === 0) {
      toast.error("No valid questions to import.");
      return;
    }

    // Require explicit confirmation for immediate auto-approval
    if (autoApprove && role === "admin") {
      setShowAutoApproveConfirm(true);
      return;
    }

    executeImport();
  };

  const executeImport = async () => {
    setShowAutoApproveConfirm(false);
    const validQuestions = parsedRows.filter(r => r.status === "valid" || r.status === "warning");
    if (validQuestions.length === 0) {
      toast.error("No valid questions to import.");
      return;
    }

    setIsImporting(true);
    try {
      const payloadQuestions = validQuestions.map(q => ({
        statement: q.statement,
        image_url: q.image_url,
        question_type: q.question_type,
        difficulty: q.difficulty,
        language: q.language,
        class_name: q.class_name,
        exam_name: q.exam_name,
        subject_name: q.subject_name,
        marks: q.marks,
        negative_marks: q.negative_marks,
        session_type: q.session_type,
        audience: q.audience,
        explanation: q.explanation,
        options: q.options
      }));

      const res = await bulkCreateQuestions({
        questions: payloadQuestions,
        autoApprove: autoApprove && role === "admin",
        source: "bulk_upload"
      });

      if (res.success) {
        const totalImported = res.imported ?? validQuestions.length;
        const totalSkipped = res.skipped ?? (parsedRows.length - totalImported);
        const dupes = res.duplicates ?? 0;
        toast.success(
          `Successfully imported ${totalImported} question${totalImported === 1 ? "" : "s"}!${
            dupes > 0 ? ` (${dupes} duplicate${dupes === 1 ? "" : "s"} skipped)` : ""
          }${
            totalSkipped > dupes ? ` (${totalSkipped - dupes} invalid row${totalSkipped - dupes === 1 ? "" : "s"} skipped)` : ""
          }`
        );
        onImportSuccess();
        onClose();
      } else {
        toast.error(res.error || "Bulk import failed.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to execute bulk import.");
    } finally {
      setIsImporting(false);
    }
  };

  // Counts for summary bar
  const totalCount = parsedRows.length;
  const validCount = parsedRows.filter(r => r.status === "valid" || r.status === "warning").length;
  const invalidCount = parsedRows.filter(r => r.status === "invalid").length;
  const duplicateCount = parsedRows.filter(r => r.isDuplicate).length;

  const filteredRows = parsedRows.filter(r => {
    if (activeFilter === "valid") return r.status === "valid" || r.status === "warning";
    if (activeFilter === "errors") return r.status === "invalid";
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#0c1424] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Bulk Question Upload
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  CSV & JSON
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Upload question callsets in bulk with schema validation, taxonomy resolution, and live preview.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {/* Dropzone & Templates Bar */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            
            {/* File Dropzone */}
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`lg:col-span-2 border-2 border-dashed rounded-xl p-6 text-center flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${
                isDragging
                  ? "border-indigo-500 bg-indigo-500/10"
                  : "border-slate-700/80 bg-slate-900/40 hover:border-slate-600 hover:bg-slate-900/60"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={e => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileProcess(e.target.files[0]);
                  }
                }}
                className="hidden"
              />

              <div className="w-12 h-12 rounded-full bg-slate-800/80 text-indigo-400 flex items-center justify-center">
                {isParsing ? (
                  <RefreshCw className="w-6 h-6 animate-spin text-indigo-400" />
                ) : file ? (
                  <FileText className="w-6 h-6 text-emerald-400" />
                ) : (
                  <Upload className="w-6 h-6" />
                )}
              </div>

              {file ? (
                <div>
                  <p className="text-sm font-semibold text-white">{file.name}</p>
                  <p className="text-xs text-slate-400">
                    {(file.size / 1024).toFixed(1)} KB • Click or drop a new file to replace
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold text-white">
                    Drag and drop your CSV or JSON file here
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    or click to browse from your computer (max 500 questions per batch)
                  </p>
                </div>
              )}
            </div>

            {/* Template Download Panel */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5 text-indigo-400" />
                  Sample Templates
                </h3>
                <p className="text-[11px] text-slate-400 leading-relaxed mb-3">
                  Download structured templates pre-formatted with all required columns and sample MCQ rows.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="w-full bg-slate-800 hover:bg-slate-700/80 text-slate-200 border border-slate-700/60 rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-emerald-400" />
                    CSV Template (.csv)
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJsonTemplate}
                  className="w-full bg-slate-800 hover:bg-slate-700/80 text-slate-200 border border-slate-700/60 rounded-lg px-3 py-2 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileCode className="w-3.5 h-3.5 text-indigo-400" />
                    JSON Template (.json)
                  </span>
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            </div>
          </div>

          {/* Validation Summary Bar */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 p-3 rounded-xl">
                
                {/* Metric counters */}
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <div className="text-slate-300">
                    Total: <span className="font-bold text-white">{totalCount}</span>
                  </div>
                  <div className="text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Valid: <span className="font-bold">{validCount}</span>
                  </div>
                  {invalidCount > 0 && (
                    <div className="text-rose-400 flex items-center gap-1">
                      <XCircle className="w-3.5 h-3.5" />
                      Invalid: <span className="font-bold">{invalidCount}</span>
                    </div>
                  )}
                  {duplicateCount > 0 && (
                    <div className="text-amber-400 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Duplicates: <span className="font-bold">{duplicateCount}</span>
                    </div>
                  )}
                </div>

                {/* Filter tabs */}
                <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-lg border border-slate-700/50 text-[11px] font-medium">
                  <button
                    onClick={() => setActiveFilter("all")}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      activeFilter === "all" ? "bg-indigo-600 text-white font-bold" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All ({totalCount})
                  </button>
                  <button
                    onClick={() => setActiveFilter("valid")}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      activeFilter === "valid" ? "bg-emerald-600 text-white font-bold" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Valid Only ({validCount})
                  </button>
                  {invalidCount > 0 && (
                    <button
                      onClick={() => setActiveFilter("errors")}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        activeFilter === "errors" ? "bg-rose-600 text-white font-bold" : "text-slate-400 hover:text-white"
                      }`}
                    >
                      Errors Only ({invalidCount})
                    </button>
                  )}
                </div>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-900/30">
                <div className="max-h-[320px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-slate-400 uppercase text-[10px] tracking-wider sticky top-0 border-b border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 w-12 text-center">#</th>
                        <th className="py-2.5 px-3 w-24">Status</th>
                        <th className="py-2.5 px-3 min-w-[240px]">Question Statement</th>
                        <th className="py-2.5 px-3 min-w-[160px]">Options & Answer</th>
                        <th className="py-2.5 px-3 w-28">Taxonomy</th>
                        <th className="py-2.5 px-3 min-w-[180px]">Validation Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-medium">
                      {filteredRows.map(row => (
                        <tr
                          key={row.index}
                          className={`hover:bg-slate-800/40 transition-colors ${
                            row.status === "invalid" ? "bg-rose-500/5" : ""
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center text-slate-500 font-mono text-[11px]">
                            {row.index}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.status === "valid" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                <Check className="w-3 h-3" /> Valid
                              </span>
                            ) : row.status === "warning" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
                                <AlertTriangle className="w-3 h-3" /> Warning
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                                <XCircle className="w-3 h-3" /> Invalid
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="line-clamp-2 text-slate-200 font-normal">
                              {row.statement || (row.image_url ? (
                                <span className="text-indigo-400 font-mono text-[11px] font-semibold flex items-center gap-1">
                                  [Image Statement]
                                </span>
                              ) : (
                                <span className="text-rose-400 italic font-semibold">(Empty Statement)</span>
                              ))}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="space-y-0.5 text-[11px]">
                              <div className="text-slate-400 font-mono">
                                Correct: <span className="text-emerald-400 font-bold">{row.correct_option || "None"}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                                {row.options.map(o => `${o.option_key}: ${o.option_text || (o.option_image_url ? "[Image]" : "")}`).join(" | ")}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-400">
                            <div>{row.difficulty} • {row.language}</div>
                            <div className="text-slate-500 text-[10px] truncate max-w-[120px]">
                              {row.subject_name || row.class_name || row.exam_name || "General"}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px]">
                            {row.errors.length > 0 ? (
                              <ul className="text-rose-400 space-y-0.5 list-disc list-inside">
                                {row.errors.map((e, eIdx) => (
                                  <li key={eIdx}>{e}</li>
                                ))}
                              </ul>
                            ) : row.warnings.length > 0 ? (
                              <ul className="text-amber-400 space-y-0.5 list-disc list-inside">
                                {row.warnings.map((w, wIdx) => (
                                  <li key={wIdx}>{w}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-emerald-400 text-[10px]">All fields verified</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-800 bg-slate-900/80 shrink-0">
          
          {/* Auto-approve toggle (Admin only) */}
          {role === "admin" ? (
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={e => setAutoApprove(e.target.checked)}
                className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span className="text-xs text-slate-300 font-medium">
                Auto-approve valid questions immediately{" "}
                <span className="text-[10px] text-slate-500">(Sets status to Approved)</span>
              </span>
            </label>
          ) : (
            <div className="text-xs text-slate-400">
              Imported questions will be saved with status <span className="text-amber-400 font-bold">Pending Review</span>.
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleImportClick}
              disabled={isImporting || validCount === 0}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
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

      </div>

      {/* Confirmation Dialog for Auto-Approval */}
      {showAutoApproveConfirm && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-[#0f172a] border border-amber-500/30 rounded-2xl p-6 shadow-2xl space-y-4 text-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Confirm Immediate Auto-Approval</h3>
                <p className="text-[11px] text-slate-400">Live Question Bank Publishing</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              You are about to import <strong className="text-amber-400">{validCount} valid question{validCount === 1 ? "" : "s"}</strong> directly as <strong className="text-emerald-400">Approved</strong> without peer review.
              These questions will become immediately live in the Question Bank and available for exam sessions.
            </p>

            <div className="p-3 bg-amber-950/30 border border-amber-500/20 rounded-xl text-[11px] text-amber-300/90 space-y-1">
              <div className="font-semibold flex items-center gap-1.5 text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Administrative Safety Policy
              </div>
              <p className="text-slate-400 text-[10px] leading-normal">
                If you prefer the standard workflow where questions are vetted before going live, cancel and uncheck the auto-approve option to import as <span className="text-amber-300 font-medium">Pending Review</span>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAutoApproveConfirm(false)}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeImport}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-600/20 transition-all cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirm & Auto-Approve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
