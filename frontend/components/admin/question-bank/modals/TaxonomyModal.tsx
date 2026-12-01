"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Edit2,
  Trash2,
  Search,
  Eye,
  Save,
  PlusCircle,
  History,
  FolderTree,
  Loader2,
  AlertTriangle,
  GraduationCap,
  Target,
  Info,
  SearchX,
  BookOpen,
  Layers,
  RefreshCw,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import {
  fetchTaxonomyMetadata,
  createTaxonomyClass,
  updateTaxonomyClass,
  deleteTaxonomyClass,
  createTaxonomyExamCategory,
  updateTaxonomyExamCategory,
  deleteTaxonomyExamCategory,
  createTaxonomySubject,
  updateTaxonomySubject,
  deleteTaxonomySubject,
  createTaxonomyTopic,
  updateTaxonomyTopic,
  deleteTaxonomyTopic,
  type ClassSubjectMappingDto,
  type ExamCategorySubjectMappingDto,
} from "@/lib/api/taxonomy";

interface TaxonomyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshMetadata: () => Promise<void>;
  metadata: {
    exams: Array<{ id: string; name: string; code: string }>;
    subjects: Array<{
      id: string;
      name: string;
      code: string;
      class_ids?: string[];
      exam_category_ids?: string[];
    }>;
    topics?: Array<{ id: string; name: string; parent_id: string | null; subject_id: string }>;
    classSubjects?: ClassSubjectMappingDto[];
    examCategorySubjects?: ExamCategorySubjectMappingDto[];
  };
}

type TaxonomyMode = "class" | "category" | "subject" | "topic";

interface TaxonomyItem {
  id: string;
  name: string;
  code?: string;
  status?: string;
  description?: string;
  created_at?: string;
  exam_id?: string;
  subject_id?: string;
  subject_name?: string;
  class_ids?: string[];
  exam_category_ids?: string[];
  exams?: { id: string; name: string; code: string } | null;
}

export default function TaxonomyModal({
  isOpen,
  onClose,
  onRefreshMetadata,
  metadata,
}: TaxonomyModalProps) {
  const [itemType, setItemType] = useState<TaxonomyMode>("class");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [examId, setExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [subjectParentFilter, setSubjectParentFilter] = useState<string>("all");
  const [topicSubjectFilter, setTopicSubjectFilter] = useState<string>("");
  const [editId, setEditId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListLoading, setIsListLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadSeqRef = useRef(0);

  // View modal state
  const [viewItem, setViewItem] = useState<{
    item: TaxonomyItem;
    type: TaxonomyMode;
  } | null>(null);

  // Delete confirmation dialog state (for all 4 taxonomy types)
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{
    id: string;
    name: string;
    code: string;
    type: TaxonomyMode;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Lists fetched from DB
  const [dbClasses, setDbClasses] = useState<TaxonomyItem[]>([]);
  const [dbExamCategories, setDbExamCategories] = useState<TaxonomyItem[]>([]);
  const [dbSubjects, setDbSubjects] = useState<TaxonomyItem[]>(metadata.subjects || []);
  const [dbTopics, setDbTopics] = useState<TaxonomyItem[]>(metadata.topics || []);
  const [dbClassSubjects, setDbClassSubjects] = useState<ClassSubjectMappingDto[]>(
    metadata.classSubjects || []
  );
  const [dbExamCategorySubjects, setDbExamCategorySubjects] = useState<
    ExamCategorySubjectMappingDto[]
  >(metadata.examCategorySubjects || []);

  // Session tracking for "Recently Added" items
  const [recentItems, setRecentItems] = useState<Array<{ id: string; label: string; type: TaxonomyMode }>>([]);

  const loadTaxonomyLists = async () => {
    const seq = ++loadSeqRef.current;
    setIsListLoading(true);
    setLoadError(null);
    try {
      const res = await fetchTaxonomyMetadata();
      if (seq !== loadSeqRef.current) return;
      setDbClasses(res.classes || []);
      setDbExamCategories(res.examCategories || []);
      setDbSubjects(res.subjects.length > 0 ? res.subjects : metadata.subjects || []);
      setDbTopics(res.topics.length > 0 ? res.topics : metadata.topics || []);
      setDbClassSubjects(res.classSubjects || []);
      setDbExamCategorySubjects(res.examCategorySubjects || []);
    } catch (err: any) {
      if (seq !== loadSeqRef.current) return;
      const message = err?.message || "Failed to load taxonomy metadata.";
      setLoadError(message);
      console.error("[TaxonomyModal] Failed to load taxonomy:", err);
    } finally {
      if (seq === loadSeqRef.current) {
        setIsListLoading(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTaxonomyLists();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteConfirmItem && !isDeleting) {
          setDeleteConfirmItem(null);
        } else if (viewItem) {
          setViewItem(null);
        } else if (!isSubmitting && !isDeleting) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, deleteConfirmItem, viewItem, isSubmitting, isDeleting, onClose]);

  // Suggest Code based on Name when adding a new item
  useEffect(() => {
    if (name && !editId && itemType !== "topic") {
      const clean = name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 12);
      setCode(clean);
    }
  }, [name, editId, itemType]);

  const resetForm = () => {
    setEditId(null);
    setName("");
    setCode("");
    setDescription("");
    setExamId("");
    setSubjectId("");
    setSelectedClassIds([]);
    setSelectedCategoryIds([]);
  };

  const toggleSelection = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const getSubjectMappedClassIds = (sub: TaxonomyItem): string[] => {
    const fromMappings = dbClassSubjects
      .filter((m) => m.subject_id === sub.id)
      .map((m) => m.class_id);
    if (fromMappings.length > 0) return Array.from(new Set(fromMappings));
    return sub.class_ids || [];
  };

  const getSubjectMappedCategoryIds = (sub: TaxonomyItem): string[] => {
    const fromMappings = dbExamCategorySubjects
      .filter((m) => m.subject_id === sub.id)
      .map((m) => m.exam_category_id);
    if (fromMappings.length > 0) return Array.from(new Set(fromMappings));
    return sub.exam_category_ids || [];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Name is required.");
      return;
    }
    if (itemType !== "topic" && !code.trim()) {
      toast.error("Unique code is required.");
      return;
    }
    if (itemType === "category" && !examId) {
      toast.error("Please select a target Exam group.");
      return;
    }
    if (itemType === "topic" && !subjectId) {
      toast.error("Please select a parent Subject.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (itemType === "class") {
        if (editId) {
          await updateTaxonomyClass(editId, name.trim(), code.trim());
          toast.success("Class updated successfully.");
          resetForm();
        } else {
          const created = await createTaxonomyClass(name.trim(), code.trim());
          toast.success("Class created successfully.");
          setRecentItems((prev) => [
            { id: created.id, label: `${created.name} (${created.code || code.trim()})`, type: "class" },
            ...prev.filter((p) => p.id !== created.id),
          ]);
          resetForm();
        }
      } else if (itemType === "category") {
        if (editId) {
          await updateTaxonomyExamCategory(editId, name.trim(), code.trim(), examId);
          toast.success("Category updated successfully.");
          resetForm();
        } else {
          const created = await createTaxonomyExamCategory(name.trim(), code.trim(), examId);
          toast.success("Exam Category created successfully.");
          setRecentItems((prev) => [
            { id: created.id, label: `${created.name} (${created.code || code.trim()})`, type: "category" },
            ...prev.filter((p) => p.id !== created.id),
          ]);
          resetForm();
        }
      } else if (itemType === "subject") {
        if (editId) {
          await updateTaxonomySubject(
            editId,
            name.trim(),
            code.trim(),
            description.trim(),
            {
              classIds: selectedClassIds,
              examCategoryIds: selectedCategoryIds,
            }
          );
          toast.success("Subject updated successfully.");
          resetForm();
        } else {
          const created = await createTaxonomySubject(
            name.trim(),
            code.trim(),
            description.trim() || undefined,
            {
              classIds: selectedClassIds,
              examCategoryIds: selectedCategoryIds,
            }
          );
          toast.success("Subject created successfully.");
          if (created?.id) {
            setRecentItems((prev) => [
              { id: created.id, label: `${created.name} (${created.code || code.trim()})`, type: "subject" },
              ...prev.filter((p) => p.id !== created.id),
            ]);
          }
          resetForm();
        }
      } else if (itemType === "topic") {
        if (editId) {
          await updateTaxonomyTopic(editId, name.trim(), subjectId, description.trim());
          toast.success("Topic updated successfully.");
          resetForm();
        } else {
          const created = await createTaxonomyTopic(
            name.trim(),
            subjectId,
            description.trim() || undefined
          );
          toast.success("Topic created successfully.");
          if (created?.id) {
            setRecentItems((prev) => [
              { id: created.id, label: created.name, type: "topic" },
              ...prev.filter((p) => p.id !== created.id),
            ]);
          }
          resetForm();
        }
      }

      await loadTaxonomyLists();
      await onRefreshMetadata();
    } catch (err: any) {
      toast.error(err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditInit = (item: TaxonomyItem) => {
    setEditId(item.id);
    setName(item.name);
    setCode((item.code || "").toUpperCase());
    setDescription(item.description || "");
    if (itemType === "category") {
      setExamId(item.exam_id || "");
    } else if (itemType === "subject") {
      setSelectedClassIds(getSubjectMappedClassIds(item));
      setSelectedCategoryIds(getSubjectMappedCategoryIds(item));
    } else if (itemType === "topic") {
      setSubjectId(item.subject_id || "");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmItem) return;
    setIsDeleting(true);
    try {
      if (deleteConfirmItem.type === "class") {
        const res = await deleteTaxonomyClass(deleteConfirmItem.id);
        toast.success(res.message || "Class successfully processed.");
      } else if (deleteConfirmItem.type === "category") {
        const res = await deleteTaxonomyExamCategory(deleteConfirmItem.id);
        toast.success(res.message || "Category successfully processed.");
      } else if (deleteConfirmItem.type === "subject") {
        const res = await deleteTaxonomySubject(deleteConfirmItem.id);
        toast.success(res.message || "Subject successfully processed.");
      } else {
        const res = await deleteTaxonomyTopic(deleteConfirmItem.id);
        toast.success(res.message || "Topic successfully processed.");
      }
      if (editId === deleteConfirmItem.id) {
        resetForm();
      }
      await loadTaxonomyLists();
      await onRefreshMetadata();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete item.");
    } finally {
      setIsDeleting(false);
      setDeleteConfirmItem(null);
    }
  };

  const availableSubjects = dbSubjects.length > 0 ? dbSubjects : metadata.subjects || [];

  const currentList: TaxonomyItem[] =
    itemType === "class"
      ? dbClasses
      : itemType === "category"
      ? dbExamCategories
      : itemType === "subject"
      ? availableSubjects.filter((sub) => {
          if (subjectParentFilter === "all") return true;
          const clsIds = getSubjectMappedClassIds(sub);
          const catIds = getSubjectMappedCategoryIds(sub);
          if (subjectParentFilter === "unmapped") {
            return clsIds.length === 0 && catIds.length === 0;
          }
          if (subjectParentFilter.startsWith("class:")) {
            const targetId = subjectParentFilter.slice("class:".length);
            return clsIds.includes(targetId);
          }
          if (subjectParentFilter.startsWith("category:")) {
            const targetId = subjectParentFilter.slice("category:".length);
            return catIds.includes(targetId);
          }
          return true;
        })
      : dbTopics.filter((t) => !topicSubjectFilter || t.subject_id === topicSubjectFilter);

  const filteredList = currentList.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.code || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  const modeMeta: Record<
    TaxonomyMode,
    { label: string; plural: string; hint: string; icon: React.ReactNode }
  > = {
    class: {
      label: "Class",
      plural: "Classes",
      hint: "Students",
      icon: <GraduationCap size={15} />,
    },
    category: {
      label: "Category",
      plural: "Categories",
      hint: "Aspirants",
      icon: <Target size={15} />,
    },
    subject: {
      label: "Subject",
      plural: "Subjects",
      hint: "Curriculum",
      icon: <BookOpen size={15} />,
    },
    topic: {
      label: "Topic",
      plural: "Topics",
      hint: "Sub-unit",
      icon: <Layers size={15} />,
    },
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 select-none animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="taxonomy-modal-title"
    >
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm transition-opacity duration-200"
      />

      {/* Modal Split-Layout Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className="relative w-full max-w-5xl h-[92vh] sm:h-[86vh] max-h-[840px] bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col shadow-2xl z-10 overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0a1020] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center text-violet-600 dark:text-violet-400 shrink-0">
              <FolderTree size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  id="taxonomy-modal-title"
                  className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight"
                >
                  Subject &amp; Category Taxonomy
                </h3>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Live Database
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Configure Student Classes, Exam Categories, Subjects, and Topics synced with Question Bank filters.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close taxonomy management"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Split Container */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden">
          {/* LEFT SECTION: FORM */}
          <div className="w-full lg:w-[390px] xl:w-[410px] p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-y-auto shrink-0 bg-slate-50/60 dark:bg-[#0a1020]">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* 4-Way Mode Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  Taxonomy Type
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-200/70 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                  {(["class", "category", "subject", "topic"] as TaxonomyMode[]).map((mode) => {
                    const active = itemType === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setItemType(mode);
                          resetForm();
                        }}
                        className={`flex items-center gap-2 py-2 px-2.5 rounded-lg cursor-pointer transition-colors ${
                          active
                            ? "bg-violet-600 text-white font-semibold shadow-sm"
                            : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60 font-medium"
                        }`}
                      >
                        {modeMeta[mode].icon}
                        <div className="text-left leading-tight">
                          <span className="text-xs font-semibold block">
                            {modeMeta[mode].label}
                          </span>
                          <span className="text-[10px] opacity-75 block">
                            {modeMeta[mode].hint}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Editing Banner */}
              {editId && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 flex items-center justify-between text-amber-800 dark:text-amber-300 text-xs">
                  <span className="font-semibold flex items-center gap-2 truncate">
                    <Edit2 size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="truncate">
                      Editing {modeMeta[itemType].label}: <strong>{name}</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[10px] text-amber-700 dark:text-amber-200 hover:underline px-2 py-1 rounded bg-amber-200/50 dark:bg-amber-500/20 font-bold uppercase cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Input: Name */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                  {modeMeta[itemType].label} Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) =>
                    setName(
                      itemType === "class" || itemType === "category"
                        ? e.target.value.toUpperCase()
                        : e.target.value
                    )
                  }
                  required
                  placeholder={
                    itemType === "class"
                      ? "e.g., CLASS 10"
                      : itemType === "category"
                      ? "e.g., ENGINEERING"
                      : itemType === "subject"
                      ? "e.g., Physics"
                      : "e.g., Kinematics"
                  }
                  className="w-full h-10 px-3.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                />
              </div>

              {/* Input: Unique Code (for Class, Category, Subject) */}
              {itemType !== "topic" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Unique Code <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] text-slate-400">Auto-suggested</span>
                  </div>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, "-"))}
                    required
                    placeholder={
                      itemType === "class"
                        ? "e.g., C10"
                        : itemType === "category"
                        ? "e.g., ENG"
                        : "e.g., PHY"
                    }
                    className="w-full h-10 px-3.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-violet-700 dark:text-violet-300 font-mono font-semibold placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 uppercase tracking-wider transition-all"
                  />
                </div>
              )}

              {/* Target Exam Group (Category Only) */}
              {itemType === "category" && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Target Exam Group <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    required
                    className="w-full h-10 px-3.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 cursor-pointer font-medium"
                  >
                    <option value="" disabled>
                      Select Target Exam...
                    </option>
                    {metadata.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name} ({ex.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Parent Context Mappings (Subject Only) */}
              {itemType === "subject" && (
                <div className="space-y-3 pt-1">
                  {/* Student Academic Classes mapping */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        Student Classes ({selectedClassIds.length})
                      </label>
                      {selectedClassIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedClassIds([])}
                          className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1527] max-h-28 overflow-y-auto">
                      {dbClasses.length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic px-1">
                          No active Classes created yet.
                        </span>
                      ) : (
                        dbClasses.map((cls) => {
                          const checked = selectedClassIds.includes(cls.id);
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() =>
                                toggleSelection(selectedClassIds, cls.id, setSelectedClassIds)
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                                checked
                                  ? "bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-500/40 font-semibold"
                                  : "bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              {checked && <Check size={11} className="shrink-0" />}
                              <span>{cls.name}</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Aspirant Exam Categories mapping */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                        Exam Categories ({selectedCategoryIds.length})
                      </label>
                      {selectedCategoryIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedCategoryIds([])}
                          className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1527] max-h-28 overflow-y-auto">
                      {dbExamCategories.length === 0 ? (
                        <span className="text-[11px] text-slate-400 italic px-1">
                          No active Exam Categories created yet.
                        </span>
                      ) : (
                        dbExamCategories.map((cat) => {
                          const checked = selectedCategoryIds.includes(cat.id);
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() =>
                                toggleSelection(
                                  selectedCategoryIds,
                                  cat.id,
                                  setSelectedCategoryIds
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                                checked
                                  ? "bg-violet-500/15 text-violet-800 dark:text-violet-300 border-violet-500/40 font-semibold"
                                  : "bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                              }`}
                            >
                              {checked && <Check size={11} className="shrink-0" />}
                              <span>{cat.name}</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                      Link this subject to the specific Student Classes or Aspirant Exam Categories where it applies.
                    </p>
                  </div>
                </div>
              )}

              {/* Parent Subject (Topic Only) */}
              {itemType === "topic" && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Parent Subject <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value);
                      if (e.target.value) setTopicSubjectFilter(e.target.value);
                    }}
                    required
                    className="w-full h-10 px-3.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 cursor-pointer font-medium"
                  >
                    <option value="" disabled>
                      Select Subject...
                    </option>
                    {availableSubjects.map((sub) => {
                      const clsNames = getSubjectMappedClassIds(sub)
                        .map((id) => dbClasses.find((c) => c.id === id)?.name)
                        .filter(Boolean);
                      const catNames = getSubjectMappedCategoryIds(sub)
                        .map((id) => dbExamCategories.find((c) => c.id === id)?.name)
                        .filter(Boolean);
                      const scopeHint = [...clsNames, ...catNames].slice(0, 2).join(", ");
                      return (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} {sub.code ? `(${sub.code.toUpperCase()})` : ""}
                          {scopeHint ? ` — ${scopeHint}` : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Optional Description (Subject & Topic) */}
              {(itemType === "subject" || itemType === "topic") && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Description <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief academic scope or syllabus summary..."
                    className="w-full h-10 px-3.5 text-xs bg-white dark:bg-[#0d1527] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                  />
                </div>
              )}

              {/* Form Submit Actions */}
              <div className="pt-2 flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-10 bg-violet-600 hover:bg-violet-500 text-white rounded-xl font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving...
                    </>
                  ) : editId ? (
                    <>
                      <Save className="w-4 h-4" />
                      Update {modeMeta[itemType].label}
                    </>
                  ) : (
                    <>
                      <PlusCircle className="w-4 h-4" />
                      Add {modeMeta[itemType].label}
                    </>
                  )}
                </button>

                {editId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="px-4 h-10 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Info footer */}
            <div className="pt-4 mt-5 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2.5 bg-white dark:bg-slate-900/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
              <Info size={15} className="text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Items created here are persisted immediately in PostgreSQL and synced across filters and question authoring.
              </p>
            </div>
          </div>

          {/* RIGHT SECTION: LIST PREVIEW */}
          <div className="flex-1 p-5 sm:p-6 flex flex-col min-h-0 overflow-hidden bg-white dark:bg-[#0d1527]">
            {/* Session Recents Panel */}
            <div className="mb-4 shrink-0">
              <div className="flex items-center justify-between mb-2 select-none">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Recently Added (This Session)
                </label>
                {recentItems.length > 0 && (
                  <span className="text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    {recentItems.length} new
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 min-h-[38px] p-2 bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 rounded-xl items-center">
                {recentItems.length === 0 ? (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 italic px-2 py-0.5">
                    No items added during this session.
                  </span>
                ) : (
                  recentItems.map((item) => (
                    <span
                      key={item.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25 text-[11px] font-semibold flex items-center gap-1.5"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {item.label}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Existing List Header */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3.5 shrink-0 gap-3 select-none">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Existing {modeMeta[itemType].plural}
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-300 text-[11px] font-semibold tabular-nums border border-violet-500/20">
                    {isListLoading ? "..." : filteredList.length}
                  </span>
                </div>

                {/* Parent Context Filter + Search */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  {itemType === "subject" && (
                    <select
                      aria-label="Filter subjects by parent class or category"
                      value={subjectParentFilter}
                      onChange={(e) => setSubjectParentFilter(e.target.value)}
                      className="h-9 px-3 text-xs bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 cursor-pointer"
                    >
                      <option value="all">All Subjects</option>
                      <option value="unmapped">Unmapped (Legacy)</option>
                      {dbClasses.length > 0 && (
                        <optgroup label="Student Classes">
                          {dbClasses.map((cls) => (
                            <option key={`cls-${cls.id}`} value={`class:${cls.id}`}>
                              Class: {cls.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {dbExamCategories.length > 0 && (
                        <optgroup label="Exam Categories">
                          {dbExamCategories.map((cat) => (
                            <option key={`cat-${cat.id}`} value={`category:${cat.id}`}>
                              Category: {cat.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  )}

                  {itemType === "topic" && (
                    <select
                      aria-label="Filter topics by parent subject"
                      value={topicSubjectFilter}
                      onChange={(e) => setTopicSubjectFilter(e.target.value)}
                      className="h-9 px-3 text-xs bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-violet-500 cursor-pointer"
                    >
                      <option value="">All Subjects</option>
                      {availableSubjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} {sub.code ? `(${sub.code.toUpperCase()})` : ""}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={`Search ${modeMeta[itemType].plural.toLowerCase()}...`}
                      className="w-full bg-slate-50 dark:bg-[#0a1020] border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        title="Clear search"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Cards Grid */}
              <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 content-start">
                {isListLoading ? (
                  Array.from({ length: 6 }).map((_, sIdx) => (
                    <div
                      key={`skeleton-${sIdx}`}
                      className="p-3.5 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/30 rounded-xl min-h-[92px] animate-pulse motion-reduce:animate-none space-y-3"
                    >
                      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3" />
                      <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                    </div>
                  ))
                ) : loadError ? (
                  <div
                    role="alert"
                    className="col-span-full py-12 px-6 flex flex-col items-center justify-center text-center gap-2.5 border border-rose-200 dark:border-rose-500/30 rounded-2xl bg-rose-50/70 dark:bg-rose-500/[0.06]"
                  >
                    <AlertTriangle className="w-8 h-8 text-rose-500 dark:text-rose-400" />
                    <span className="font-semibold text-sm text-rose-800 dark:text-rose-200">
                      Failed to load taxonomy
                    </span>
                    <span className="text-xs text-rose-700 dark:text-rose-300 max-w-md break-words">
                      {loadError}
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadTaxonomyLists()}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg shadow-sm transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </div>
                ) : filteredList.length === 0 ? (
                  <div className="col-span-full py-14 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 text-xs gap-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/70 dark:bg-[#0a1020]/50 p-6">
                    {searchQuery ? (
                      <>
                        <SearchX className="w-8 h-8 text-slate-400 mb-1" />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          No matching items found
                        </span>
                        <span className="text-[11px] text-slate-500">
                          No {modeMeta[itemType].plural.toLowerCase()} match &ldquo;{searchQuery}&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="mt-2 px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 rounded-lg border border-violet-500/20 transition-colors cursor-pointer"
                        >
                          Clear Search Filter
                        </button>
                      </>
                    ) : (
                      <>
                        <FolderTree className="w-8 h-8 text-slate-400 mb-1" />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          No {modeMeta[itemType].plural.toLowerCase()} in database
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Use the form on the left to add a {modeMeta[itemType].label.toLowerCase()}.
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  filteredList.map((item) => {
                    const isEditing = editId === item.id;
                    const isRecent = recentItems.some((r) => r.id === item.id);
                    const supportsCrud = true;
                    const parentSubjectName =
                      itemType === "topic" && item.subject_id
                        ? availableSubjects.find((s) => s.id === item.subject_id)?.name || item.subject_name
                        : undefined;
                    const subjectClassNames =
                      itemType === "subject"
                        ? getSubjectMappedClassIds(item)
                            .map((id) => dbClasses.find((c) => c.id === id)?.name)
                            .filter(Boolean)
                        : [];
                    const subjectCatNames =
                      itemType === "subject"
                        ? getSubjectMappedCategoryIds(item)
                            .map((id) => dbExamCategories.find((c) => c.id === id)?.name)
                            .filter(Boolean)
                        : [];
                    const mappedSubjectCount =
                      itemType === "class"
                        ? dbClassSubjects.filter((m) => m.class_id === item.id).length
                        : itemType === "category"
                          ? dbExamCategorySubjects.filter((m) => m.exam_category_id === item.id).length
                          : 0;

                    return (
                      <div
                        key={item.id}
                        tabIndex={0}
                        className={`group relative p-3.5 border rounded-xl transition-all duration-150 flex flex-col justify-between min-h-[96px] focus:outline-none focus:ring-2 focus:ring-violet-500/40 ${
                          isEditing
                            ? "bg-amber-50 dark:bg-amber-500/[0.08] border-amber-400 dark:border-amber-500/50"
                            : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 hover:bg-white dark:hover:bg-slate-800/70 hover:border-violet-400 dark:hover:border-violet-500/40"
                        }`}
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-1.5 justify-between">
                            <span
                              className="text-xs font-bold text-slate-900 dark:text-white truncate block tracking-tight"
                              title={item.name}
                            >
                              {item.name}
                            </span>
                            {isRecent && (
                              <span
                                className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                                title="Added this session"
                              />
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {item.code && (
                              <span className="font-mono text-[10px] text-violet-700 dark:text-violet-300 bg-violet-500/10 px-2 py-0.5 rounded border border-violet-500/20 font-semibold uppercase tracking-wider">
                                {item.code}
                              </span>
                            )}
                            {itemType === "category" && item.exams && (
                              <span
                                className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[130px]"
                                title={`Target Exam: ${item.exams.name}`}
                              >
                                • {item.exams.name}
                              </span>
                            )}
                            {(itemType === "class" || itemType === "category") && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                • {mappedSubjectCount} subject{mappedSubjectCount === 1 ? "" : "s"}
                              </span>
                            )}
                            {itemType === "topic" && parentSubjectName && (
                              <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-medium truncate max-w-[160px]">
                                • {parentSubjectName}
                              </span>
                            )}
                            {itemType === "subject" && (
                              subjectClassNames.length > 0 || subjectCatNames.length > 0 ? (
                                <>
                                  {subjectClassNames.slice(0, 2).map((cName, idx) => (
                                    <span
                                      key={`sc-${idx}`}
                                      className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 truncate max-w-[110px]"
                                    >
                                      {cName}
                                    </span>
                                  ))}
                                  {subjectCatNames.slice(0, 2).map((catName, idx) => (
                                    <span
                                      key={`ec-${idx}`}
                                      className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 truncate max-w-[110px]"
                                    >
                                      {catName}
                                    </span>
                                  ))}
                                  {subjectClassNames.length + subjectCatNames.length > 4 && (
                                    <span className="text-[10px] text-slate-400">
                                      +{subjectClassNames.length + subjectCatNames.length - 4}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                  Unmapped (Legacy)
                                </span>
                              )
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-200/80 dark:border-slate-800/60 mt-2">
                          <button
                            type="button"
                            onClick={() => setViewItem({ item, type: itemType })}
                            title="View Details"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Eye size={14} />
                          </button>

                          {supportsCrud && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEditInit(item)}
                                title="Edit Item"
                                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-300 hover:bg-violet-500/10 transition-colors cursor-pointer"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteConfirmItem({
                                    id: item.id,
                                    name: item.name,
                                    code: item.code || "",
                                    type: itemType,
                                  })
                                }
                                title="Delete Item"
                                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* VIEW DETAILS MODAL */}
      <AnimatePresence>
        {viewItem && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewItem(null)}
              className="absolute inset-0 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="relative w-full max-w-md bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-slate-900 dark:text-white"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-violet-500/10 border border-violet-500/20 rounded-xl text-violet-600 dark:text-violet-400">
                    {modeMeta[viewItem.type].icon}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Taxonomy Details
                    </h4>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold">
                      {modeMeta[viewItem.type].label}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-200/80 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Name</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {viewItem.item.name}
                  </span>
                </div>
                {viewItem.item.code && (
                  <div className="flex justify-between py-2 border-b border-slate-200/80 dark:border-slate-800/60">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Unique Code
                    </span>
                    <span className="font-mono font-bold text-violet-600 dark:text-violet-400 uppercase">
                      {viewItem.item.code}
                    </span>
                  </div>
                )}
                {viewItem.type === "category" && viewItem.item.exams && (
                  <div className="flex justify-between py-2 border-b border-slate-200/80 dark:border-slate-800/60">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      Target Exam
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {viewItem.item.exams.name}
                    </span>
                  </div>
                )}
                <div className="flex justify-between py-2 border-b border-slate-200/80 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    Database ID
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                    {viewItem.item.id}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Status</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold uppercase">
                    {viewItem.item.status || "Active"}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleEditInit(viewItem.item);
                    setViewItem(null);
                  }}
                  className="flex-1 h-9 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Edit2 size={13} /> Edit Item
                </button>
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="px-4 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs cursor-pointer transition-colors border border-slate-200 dark:border-slate-700 ml-auto"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION DIALOG */}
      <AnimatePresence>
        {deleteConfirmItem && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeleteConfirmItem(null)}
              className="absolute inset-0 bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="relative w-full max-w-sm bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center text-slate-900 dark:text-white"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete {modeMeta[deleteConfirmItem.type].label}?
                </h4>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
                  &ldquo;{deleteConfirmItem.name}&rdquo;{deleteConfirmItem.code ? ` (${deleteConfirmItem.code})` : ""}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                  If questions, topics, mocks, or student profiles are linked to this item, it will be safely
                  deactivated to preserve historical integrity.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteConfirmItem(null)}
                  className="flex-1 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs cursor-pointer transition-colors border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isDeleting ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
