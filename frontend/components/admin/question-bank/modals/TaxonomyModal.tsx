"use client";

import React, { useState, useEffect } from "react";
import { 
  X, 
  Plus, 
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
  CheckCircle2, 
  Info,
  SearchX,
  Sparkles,
  Clock,
  Check,
  RefreshCw
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

import { 
  createClass, 
  updateClass, 
  deleteClass, 
  createExamCategory, 
  updateExamCategory, 
  deleteExamCategory, 
  getQuestionMetadata 
} from "@/lib/actions/question";

interface TaxonomyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshMetadata: () => Promise<void>;
  metadata: {
    exams: Array<{ id: string; name: string; code: string }>;
    subjects: Array<{ id: string; name: string; code: string }>;
  };
}

interface TaxonomyItem {
  id: string;
  name: string;
  code: string;
  status?: string;
  created_at?: string;
  exam_id?: string;
  exams?: { id: string; name: string; code: string } | null;
}

export default function TaxonomyModal({
  isOpen,
  onClose,
  onRefreshMetadata,
  metadata
}: TaxonomyModalProps) {
  // Mode selector: Class (Students) vs Category (Aspirants)
  const [itemType, setItemType] = useState<"class" | "category">("class");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [examId, setExamId] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListLoading, setIsListLoading] = useState(false);

  // View modal state
  const [viewItem, setViewItem] = useState<{
    item: TaxonomyItem;
    type: "class" | "category";
  } | null>(null);

  // Delete confirmation dialog state
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<{
    id: string;
    name: string;
    code: string;
    type: "class" | "category";
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Lists fetched from DB
  const [dbClasses, setDbClasses] = useState<TaxonomyItem[]>([]);
  const [dbExamCategories, setDbExamCategories] = useState<TaxonomyItem[]>([]);

  // Session tracking for "Recently Added" items (IDs)
  const [recentItems, setRecentItems] = useState<Set<string>>(new Set());

  // Load existing classes & categories from database
  const loadTaxonomyLists = async () => {
    setIsListLoading(true);
    try {
      const res = await getQuestionMetadata();
      if (res.success) {
        setDbClasses(res.classes || []);
        setDbExamCategories((res as any).examCategories || []);
      }
    } catch (err) {
      console.error("[TaxonomyModal] Failed to load taxonomy:", err);
    } finally {
      setIsListLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTaxonomyLists();
    }
  }, [isOpen]);

  // Generate suggested Code based on Name if adding new item
  useEffect(() => {
    if (name && !editId) {
      const clean = name.trim().toUpperCase().replace(/[^A-Z0-9]/g, "-").slice(0, 10);
      setCode(clean);
    }
  }, [name, editId]);

  // Form Submit (Create or Update)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      toast.error("Name and Code are required.");
      return;
    }
    if (itemType === "category" && !examId) {
      toast.error("Please select a target Exam group.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (itemType === "class") {
        if (editId) {
          const res = await updateClass(editId, name.trim(), code.trim());
          if (res.success) {
            toast.success("Class updated successfully in database!");
            setEditId(null);
            setName("");
            setCode("");
          } else {
            toast.error(res.error || "Failed to update Class.");
          }
        } else {
          const res = await createClass(name.trim(), code.trim());
          if (res.success && (res.class || (res as any).data?.class)) {
            const created = res.class || (res as any).data?.class;
            toast.success("Class created successfully!");
            setRecentItems(prev => new Set(prev).add(created.id));
            setName("");
            setCode("");
          } else {
            toast.error(res.error || "Failed to create Class.");
          }
        }
      } else {
        // Category (Exam Category)
        if (editId) {
          const res = await updateExamCategory(editId, name.trim(), code.trim(), examId);
          if (res.success) {
            toast.success("Category updated successfully in database!");
            setEditId(null);
            setName("");
            setCode("");
            setExamId("");
          } else {
            toast.error(res.error || "Failed to update Category.");
          }
        } else {
          const res = await createExamCategory(name.trim(), code.trim(), examId);
          if (res.success && (res.examCategory || (res as any).data?.examCategory)) {
            const created = res.examCategory || (res as any).data?.examCategory;
            toast.success("Exam Category created successfully!");
            setRecentItems(prev => new Set(prev).add(created.id));
            setName("");
            setCode("");
            setExamId("");
          } else {
            toast.error(res.error || "Failed to create Category.");
          }
        }
      }

      await loadTaxonomyLists();
      await onRefreshMetadata();
    } catch (err: any) {
      toast.error(err.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditInit = (item: TaxonomyItem) => {
    setEditId(item.id);
    setName(item.name.toUpperCase());
    setCode(item.code.toUpperCase());
    if (itemType === "category") {
      setExamId(item.exam_id || "");
    }
  };

  const handleCancelEdit = () => {
    setEditId(null);
    setName("");
    setCode("");
    setExamId("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmItem) return;
    setIsDeleting(true);
    try {
      if (deleteConfirmItem.type === "class") {
        const res = await deleteClass(deleteConfirmItem.id);
        if (res.success) {
          toast.success(res.message || "Class successfully processed.");
          await loadTaxonomyLists();
          await onRefreshMetadata();
        } else {
          toast.error(res.error || "Failed to delete class.");
        }
      } else {
        const res = await deleteExamCategory(deleteConfirmItem.id);
        if (res.success) {
          toast.success(res.message || "Category successfully processed.");
          await loadTaxonomyLists();
          await onRefreshMetadata();
        } else {
          toast.error(res.error || "Failed to delete Category.");
        }
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete item.");
    } finally {
      setIsDeleting(false);
      setDeleteConfirmItem(null);
    }
  };

  // Search filter list
  const currentList = itemType === "class" ? dbClasses : dbExamCategories;
  const filteredList = currentList.filter(item =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 select-none animate-in fade-in duration-200">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-md transition-opacity duration-200"
      />

      {/* Modal Split-Layout Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 12 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="relative w-full max-w-5xl h-[92vh] sm:h-[86vh] max-h-[840px] bg-[#0c1424] border border-slate-800/90 rounded-2xl flex flex-col shadow-[0_30px_70px_rgba(0,0,0,0.7)] z-10 overflow-hidden text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800/80 bg-slate-900/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400 shrink-0 shadow-inner">
              <FolderTree size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  Taxonomy Management
                </h3>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Live Database
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Configure academic Classes for Students and competitive Categories for Aspirants.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700/60 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            title="Close (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* Split Container: Left = Form, Right = List */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden">
          
          {/* ================= LEFT SECTION: FORM ================= */}
          <div className="w-full lg:w-[380px] xl:w-[410px] p-5 sm:p-6 border-b lg:border-b-0 lg:border-r border-slate-800/80 flex flex-col justify-between overflow-y-auto no-scrollbar shrink-0 bg-slate-950/40">
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Mode Toggle: Class (Students) vs Category (Aspirants) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  Select Mode
                </label>
                <div className="relative grid grid-cols-2 p-1 bg-slate-900/80 rounded-xl border border-slate-800/90 shadow-inner">
                  <button
                    type="button"
                    onClick={() => {
                      setItemType("class");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex items-center justify-center gap-2 py-2 px-3 rounded-lg cursor-pointer transition-all ${
                      itemType === "class"
                        ? "bg-indigo-600 text-white font-bold shadow-md shadow-indigo-600/30"
                        : "text-slate-400 hover:text-slate-200 font-semibold hover:bg-slate-800/40"
                    }`}
                  >
                    <GraduationCap size={16} />
                    <div className="text-left leading-tight">
                      <span className="text-xs font-bold block">Class</span>
                      <span className="text-[9px] opacity-75 font-medium block">Students</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setItemType("category");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex items-center justify-center gap-2 py-2 px-3 rounded-lg cursor-pointer transition-all ${
                      itemType === "category"
                        ? "bg-indigo-600 text-white font-bold shadow-md shadow-indigo-600/30"
                        : "text-slate-400 hover:text-slate-200 font-semibold hover:bg-slate-800/40"
                    }`}
                  >
                    <Target size={16} />
                    <div className="text-left leading-tight">
                      <span className="text-xs font-bold block">Category</span>
                      <span className="text-[9px] opacity-75 font-medium block">Aspirants</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Editing Banner */}
              {editId && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between text-amber-300 text-xs shadow-sm">
                  <span className="font-semibold flex items-center gap-2">
                    <Edit2 size={13} className="text-amber-400 shrink-0" />
                    <span>
                      Editing {itemType === "class" ? "Class" : "Category"}:{" "}
                      <strong className="text-white">{name}</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="text-[10px] text-amber-200 hover:text-white px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 font-bold uppercase transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Input: Name */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  {itemType === "class" ? "Class Name" : "Category Name"}{" "}
                  <span className="text-indigo-400 font-normal">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  required
                  placeholder={itemType === "class" ? "e.g., CLASS 10" : "e.g., ENGINEERING"}
                  className="w-full h-10 px-3.5 text-xs bg-slate-900/80 border border-slate-800 rounded-xl text-white font-bold placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all shadow-inner"
                />
              </div>

              {/* Input: Code */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    Unique Code <span className="text-indigo-400 font-normal">*</span>
                  </label>
                  <span className="text-[10px] text-slate-500">Auto-suggested</span>
                </div>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, "-"))}
                  required
                  placeholder={itemType === "class" ? "e.g., C10" : "e.g., ENG"}
                  className="w-full h-10 px-3.5 text-xs bg-slate-900/80 border border-slate-800 rounded-xl text-indigo-300 font-mono font-bold placeholder:text-slate-500 placeholder:font-normal focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 uppercase tracking-wider transition-all shadow-inner"
                />
              </div>

              {/* Target Exam Group (Category Only) */}
              {itemType === "category" && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                    Target Exam Group <span className="text-indigo-400 font-normal">*</span>
                  </label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    required
                    className="w-full h-10 px-3.5 text-xs bg-slate-900/90 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 cursor-pointer font-semibold shadow-inner"
                  >
                    <option value="" disabled className="bg-slate-900 text-slate-400">Select Target Exam...</option>
                    {metadata.exams.map((ex) => (
                      <option key={ex.id} value={ex.id} className="bg-slate-900 text-white font-medium">
                        {ex.name} ({ex.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Save Form Actions */}
              <div className="pt-3 flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-10 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold text-xs shadow-lg shadow-indigo-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-[0.98]"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Saving to Database...
                    </>
                  ) : editId ? (
                    <>
                      <Save className="w-4 h-4" />
                      Update {itemType === "class" ? "Class" : "Category"}
                    </>
                  ) : (
                    <>
                      <PlusCircle className="w-4 h-4" />
                      Add {itemType === "class" ? "Class" : "Category"}
                    </>
                  )}
                </button>

                {editId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-4 h-10 text-xs font-semibold text-slate-300 bg-slate-800/80 hover:bg-slate-700 hover:text-white rounded-xl transition-all cursor-pointer border border-slate-700/60"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Info footer box */}
            <div className="pt-4 mt-6 border-t border-slate-800/70 text-[11px] text-slate-400 flex items-start gap-2.5 bg-slate-900/30 p-3 rounded-xl border border-slate-800/40">
              <Info size={15} className="text-indigo-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Items created here are instantly persisted in PostgreSQL and made immediately available for question taxonomy filtering and exam assignment.
              </p>
            </div>
          </div>

          {/* ================= RIGHT SECTION: LIST PREVIEW ================= */}
          <div className="flex-1 p-5 sm:p-6 flex flex-col min-h-0 overflow-hidden bg-slate-900/10">
            
            {/* Session Recents Panel */}
            <div className="mb-4 shrink-0">
              <div className="flex items-center justify-between mb-2 select-none">
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-emerald-400" />
                  Recently Added (This Session)
                </label>
                {recentItems.size > 0 && (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full">
                    {recentItems.size} new
                  </span>
                )}
              </div>
              
              <div className="flex flex-wrap gap-2 min-h-[38px] p-2 bg-slate-950/40 border border-slate-800/80 rounded-xl items-center content-center">
                {isListLoading ? (
                  /* Recently Added Skeleton */
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-24 rounded-lg bg-slate-800/60 animate-pulse motion-reduce:animate-none" />
                    <div className="h-6 w-20 rounded-lg bg-slate-800/60 animate-pulse motion-reduce:animate-none" />
                  </div>
                ) : recentItems.size === 0 ? (
                  <span className="text-[11px] text-slate-500 italic font-medium px-2 py-0.5 select-none">
                    No items added during this session.
                  </span>
                ) : (
                  Array.from(recentItems).map(id => {
                    const matched = (itemType === "class" ? dbClasses : dbExamCategories).find(x => x.id === id);
                    if (!matched) return null;
                    return (
                      <span
                        key={id}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 text-[10px] font-bold tracking-wide flex items-center gap-1.5 shadow-sm"
                      >
                        {matched.name} ({matched.code})
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            {/* Existing List Header */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3.5 shrink-0 gap-3 select-none">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Existing {itemType === "class" ? "Classes" : "Categories"}
                  </label>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 text-[10.5px] font-bold border border-indigo-500/20">
                    {isListLoading ? "..." : filteredList.length}
                  </span>
                </div>
                
                {/* Search */}
                <div className="relative w-full sm:w-60 md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name or code..."
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all shadow-inner"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                      title="Clear search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Items Card List Grid */}
              <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 no-scrollbar content-start">
                {isListLoading ? (
                  /* ================= SKELETON LOADING CARDS ================= */
                  Array.from({ length: 6 }).map((_, sIdx) => (
                    <div
                      key={`skeleton-${sIdx}`}
                      className="p-3.5 border border-slate-800/60 bg-slate-900/30 rounded-xl flex flex-col justify-between min-h-[96px] animate-pulse motion-reduce:animate-none space-y-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="h-4 bg-slate-800/80 rounded w-2/3" />
                          <div className="h-3 w-3 bg-slate-800/60 rounded-full" />
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-5 bg-indigo-500/10 border border-indigo-500/20 rounded w-14" />
                          <div className="h-4 bg-slate-800/60 rounded w-24" />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-800/40">
                        <div className="w-6 h-6 rounded-lg bg-slate-800/70" />
                        <div className="w-6 h-6 rounded-lg bg-slate-800/70" />
                        <div className="w-6 h-6 rounded-lg bg-slate-800/70" />
                      </div>
                    </div>
                  ))
                ) : filteredList.length === 0 ? (
                  /* ================= EMPTY STATE ================= */
                  <div className="col-span-full py-16 flex flex-col items-center justify-center text-slate-400 text-xs gap-2 select-none border border-dashed border-slate-800 rounded-2xl bg-slate-950/20 p-6">
                    {searchQuery ? (
                      <>
                        <SearchX className="w-8 h-8 text-slate-500 mb-1" />
                        <span className="font-semibold text-slate-300">No matching items found</span>
                        <span className="text-[11px] text-slate-500">
                          No {itemType === "class" ? "classes" : "categories"} match "{searchQuery}"
                        </span>
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          className="mt-2 px-3 py-1 text-xs font-semibold text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20 rounded-lg border border-indigo-500/20 transition-colors"
                        >
                          Clear Search Filter
                        </button>
                      </>
                    ) : (
                      <>
                        <FolderTree className="w-8 h-8 text-slate-500 mb-1" />
                        <span className="font-semibold text-slate-300">
                          No {itemType === "class" ? "classes" : "categories"} in database
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Use the form on the left to create your first {itemType === "class" ? "class" : "category"}.
                        </span>
                      </>
                    )}
                  </div>
                ) : (
                  /* ================= LOADED CARDS WITH HOVER-REVEAL ACTIONS ================= */
                  filteredList.map((item) => {
                    const isEditing = editId === item.id;
                    const isRecent = recentItems.has(item.id);

                    return (
                      <div
                        key={item.id}
                        tabIndex={0}
                        className={`group relative p-3.5 border rounded-xl shadow-sm transition-all duration-150 flex flex-col justify-between min-h-[96px] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                          isEditing
                            ? "bg-amber-500/[0.08] border-amber-500/50 ring-1 ring-amber-500/30"
                            : "border-slate-800/90 bg-slate-900/50 hover:bg-slate-850 hover:border-indigo-500/40 hover:shadow-md"
                        }`}
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex items-center gap-1.5 justify-between">
                            <span 
                              className="text-xs font-bold text-white truncate block tracking-tight"
                              title={item.name}
                            >
                              {item.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isEditing && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                  Editing
                                </span>
                              )}
                              {isRecent && (
                                <span 
                                  className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" 
                                  title="Added this session" 
                                />
                              )}
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[9.5px] text-indigo-300 bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20 font-bold uppercase tracking-wider">
                              {item.code}
                            </span>
                            {itemType === "category" && item.exams && (
                              <span 
                                className="text-[10px] text-slate-400 truncate max-w-[130px] flex items-center gap-1"
                                title={`Target Exam: ${item.exams.name}`}
                              >
                                • {item.exams.name}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Card Action Buttons (Hover-reveal on desktop, always accessible on touch & keyboard focus) */}
                        <div className="flex items-center justify-end gap-1 pt-2 border-t border-slate-800/50 mt-2 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 opacity-100 transition-opacity duration-150">
                          {/* View action */}
                          <button
                            type="button"
                            onClick={() => setViewItem({ item, type: itemType })}
                            title="View Details"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <Eye size={14} />
                          </button>

                          {/* Edit action */}
                          <button
                            type="button"
                            onClick={() => handleEditInit(item)}
                            title="Edit Item"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/20 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500"
                          >
                            <Edit2 size={14} />
                          </button>

                          {/* Delete action */}
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmItem({
                              id: item.id,
                              name: item.name,
                              code: item.code,
                              type: itemType
                            })}
                            title="Delete Item"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-rose-500"
                          >
                            <Trash2 size={14} />
                          </button>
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
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="relative w-full max-w-md bg-[#0f172a] border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-white"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-indigo-400">
                    {viewItem.type === "class" ? <GraduationCap size={18} /> : <Target size={18} />}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Taxonomy Details</h4>
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">
                      {viewItem.type === "class" ? "Student Class" : "Aspirant Exam Category"}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setViewItem(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 font-medium">Name</span>
                  <span className="font-bold text-white">{viewItem.item.name}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 font-medium">Unique Code</span>
                  <span className="font-mono font-bold text-indigo-400 uppercase">{viewItem.item.code}</span>
                </div>
                {viewItem.type === "category" && viewItem.item.exams && (
                  <div className="flex justify-between py-2 border-b border-slate-800/60">
                    <span className="text-slate-400 font-medium">Target Exam</span>
                    <span className="font-semibold text-slate-200">{viewItem.item.exams.name}</span>
                  </div>
                )}
                <div className="flex justify-between py-2 border-b border-slate-800/60">
                  <span className="text-slate-400 font-medium">Database ID</span>
                  <span className="font-mono text-[10px] text-slate-400 truncate max-w-[200px]">{viewItem.item.id}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-400 font-medium">Status</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-bold uppercase">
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
                  className="flex-1 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md shadow-indigo-600/20"
                >
                  <Edit2 size={13} /> Edit Item
                </button>
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="px-4 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-semibold text-xs cursor-pointer transition-all border border-slate-700/60"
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
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.96, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              transition={{ duration: 0.15, ease: "easeOut" }}
              className="relative w-full max-w-sm bg-[#0f172a] border border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center text-white"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-400 flex items-center justify-center shadow-inner">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-white">
                  Delete {deleteConfirmItem.type === "class" ? "Class" : "Category"}?
                </h4>
                <p className="text-xs text-slate-300 font-bold">
                  "{deleteConfirmItem.name}" ({deleteConfirmItem.code})
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                  If questions or student profiles are linked to this item, it will be safely deactivated to preserve existing records without breaking database integrity.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteConfirmItem(null)}
                  className="flex-1 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-semibold text-xs cursor-pointer transition-all border border-slate-700/60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md shadow-rose-600/25 cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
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
