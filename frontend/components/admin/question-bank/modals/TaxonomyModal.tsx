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
  Info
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 select-none">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/75 backdrop-blur-md transition-opacity duration-200"
      />

      {/* Modal Split-Layout Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="relative w-full max-w-5xl h-[calc(100vh-40px)] max-h-[820px] bg-slate-900/95 dark:bg-[#0c1322]/95 backdrop-blur-xl border border-white/10 dark:border-white/[0.08] rounded-2xl flex flex-col shadow-[0_32px_64px_rgba(0,0,0,0.6)] z-10 overflow-hidden text-slate-100"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/15 border border-indigo-500/25 rounded-xl text-indigo-400">
              <FolderTree size={20} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                Taxonomy Management
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  Database Connected
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Configure academic Classes for Students and competitive Categories for Aspirants.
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

        {/* Split Container: Left = Form, Right = List */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 relative overflow-hidden">
          
          {/* ================= LEFT SECTION: FORM ================= */}
          <div className="w-full md:w-5/12 p-5 sm:p-6 border-b md:border-b-0 md:border-r border-white/[0.08] flex flex-col justify-between overflow-y-auto no-scrollbar shrink-0 bg-white/[0.01]">
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Mode Toggle: Class (Students) vs Category (Aspirants) */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                  Select Mode
                </label>
                <div className="relative grid grid-cols-2 p-1 bg-white/[0.04] rounded-xl border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setItemType("class");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex items-center justify-center gap-2 py-2 rounded-lg cursor-pointer transition-all ${
                      itemType === "class"
                        ? "bg-indigo-600 text-white font-bold shadow-md shadow-indigo-500/20"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <GraduationCap size={15} />
                    <div className="text-left leading-tight">
                      <span className="text-xs block">Class</span>
                      <span className="text-[8px] opacity-75 block">Students</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setItemType("category");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex items-center justify-center gap-2 py-2 rounded-lg cursor-pointer transition-all ${
                      itemType === "category"
                        ? "bg-indigo-600 text-white font-bold shadow-md shadow-indigo-500/20"
                        : "text-slate-400 hover:text-slate-200 font-semibold"
                    }`}
                  >
                    <Target size={15} />
                    <div className="text-left leading-tight">
                      <span className="text-xs block">Category</span>
                      <span className="text-[8px] opacity-75 block">Aspirants</span>
                    </div>
                  </button>
                </div>
              </div>

              {/* Editing Banner */}
              {editId && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between text-amber-300 text-xs">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Edit2 size={13} /> Editing {itemType === "class" ? "Class" : "Category"}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="text-[10px] text-amber-200 hover:underline uppercase font-bold"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Input: Name */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                  {itemType === "class" ? "Class Name" : "Category Name"}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  required
                  placeholder={itemType === "class" ? "e.g., CLASS 10" : "e.g., ENGINEERING"}
                  className="w-full h-10 px-3 text-xs bg-white/[0.04] border border-white/[0.1] rounded-xl text-white font-bold placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 transition-all"
                />
              </div>

              {/* Input: Code */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                  Unique Code
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, "-"))}
                  required
                  placeholder={itemType === "class" ? "e.g., C10" : "e.g., ENG"}
                  className="w-full h-10 px-3 text-xs bg-white/[0.04] border border-white/[0.1] rounded-xl text-white font-black placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30 uppercase tracking-wider transition-all"
                />
              </div>

              {/* Target Exam Group (Category Only) */}
              {itemType === "category" && (
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                    Target Exam Group
                  </label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    required
                    className="w-full h-10 px-3 text-xs bg-[#121c2e] border border-white/[0.1] rounded-xl text-white focus:outline-none focus:border-indigo-500 cursor-pointer font-bold"
                  >
                    <option value="" disabled>Select Target Exam...</option>
                    {metadata.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name} ({ex.code})</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Save Form Actions */}
              <div className="pt-4 flex gap-2.5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 h-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : editId ? (
                    <Save className="w-4 h-4" />
                  ) : (
                    <PlusCircle className="w-4 h-4" />
                  )}
                  {editId ? "Update Item" : `Add ${itemType === "class" ? "Class" : "Category"}`}
                </button>

                {editId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-4 h-10 text-xs font-bold text-slate-300 bg-white/[0.06] hover:bg-white/[0.1] rounded-xl transition-all cursor-pointer border border-white/[0.08]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            {/* Info footer box */}
            <div className="pt-4 mt-4 border-t border-white/[0.06] text-[10.5px] text-slate-400 flex items-start gap-2">
              <Info size={14} className="text-indigo-400 shrink-0 mt-0.5" />
              <span>
                Taxonomy items created here are instantly saved in PostgreSQL and appear across student/aspirant question creator dropdowns.
              </span>
            </div>
          </div>

          {/* ================= RIGHT SECTION: LIST PREVIEW ================= */}
          <div className="flex-1 p-5 sm:p-6 flex flex-col min-h-0 overflow-hidden bg-white/[0.01]">
            
            {/* Session Recents Panel */}
            <div className="mb-4 shrink-0">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1.5 select-none">
                <History className="w-3.5 h-3.5 text-emerald-400" />
                Recently Added (This Session)
              </label>
              
              <div className="flex flex-wrap gap-2 min-h-[36px] p-2 bg-white/[0.02] border border-white/[0.06] rounded-xl content-center">
                {recentItems.size === 0 ? (
                  <span className="text-[10px] text-slate-500 italic font-medium px-2 py-0.5 select-none">
                    No items added during this session.
                  </span>
                ) : (
                  Array.from(recentItems).map(id => {
                    const matched = (itemType === "class" ? dbClasses : dbExamCategories).find(x => x.id === id);
                    if (!matched) return null;
                    return (
                      <span
                        key={id}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold tracking-wide flex items-center gap-1.5 shadow-sm"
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
              <div className="flex items-center justify-between mb-3 shrink-0 gap-3 select-none">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-white uppercase tracking-wider">
                    Existing {itemType === "class" ? "Classes" : "Categories"}
                  </label>
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 text-[10.5px] font-bold border border-indigo-500/25">
                    {filteredList.length}
                  </span>
                </div>
                
                {/* Search */}
                <div className="relative w-44 sm:w-56">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name or code..."
                    className="w-full bg-white/[0.04] border border-white/[0.1] rounded-xl pl-9 pr-3 py-1.5 text-xs font-medium text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 transition-all"
                  />
                </div>
              </div>

              {/* Items Card List Grid */}
              <div className="flex-1 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 no-scrollbar content-start">
                {isListLoading ? (
                  <div className="col-span-full py-16 flex flex-col items-center justify-center text-slate-400 text-xs gap-2 select-none">
                    <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
                    <span>Syncing database taxonomy...</span>
                  </div>
                ) : filteredList.length === 0 ? (
                  <div className="col-span-full text-center py-16 text-slate-500 text-xs italic select-none">
                    No taxonomy items found.
                  </div>
                ) : (
                  filteredList.map((item) => (
                    <div
                      key={item.id}
                      className="group relative p-3.5 border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.06] hover:border-indigo-500/40 rounded-xl shadow-sm transition-all duration-200 flex flex-col justify-between min-h-[80px]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 justify-between">
                          <span className="text-xs font-bold text-white truncate block">
                            {item.name}
                          </span>
                          {recentItems.has(item.id) && (
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Added this session" />
                          )}
                        </div>
                        
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] text-indigo-300 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20 font-bold uppercase tracking-wider">
                            {item.code}
                          </span>
                          {itemType === "category" && item.exams && (
                            <span className="text-[9px] text-slate-400 truncate max-w-[120px]">
                              • {item.exams.name}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Action Buttons (always visible or on hover) */}
                      <div className="flex items-center justify-end gap-1 pt-2 border-t border-white/[0.04] mt-2">
                        {/* View action */}
                        <button
                          type="button"
                          onClick={() => setViewItem({ item, type: itemType })}
                          title="View Details"
                          className="p-1 rounded-lg hover:bg-white/[0.08] text-slate-400 hover:text-white transition-all cursor-pointer"
                        >
                          <Eye size={13} />
                        </button>

                        {/* Edit action */}
                        <button
                          type="button"
                          onClick={() => handleEditInit(item)}
                          title="Edit"
                          className="p-1 rounded-lg hover:bg-indigo-500/20 text-slate-400 hover:text-indigo-400 transition-all cursor-pointer"
                        >
                          <Edit2 size={13} />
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
                          title="Delete"
                          className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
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
              className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-md bg-[#0f172a] border border-white/[0.1] rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-white"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-indigo-500/15 rounded-xl text-indigo-400">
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
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08]"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
                  <span className="text-slate-400">Name</span>
                  <span className="font-bold text-white">{viewItem.item.name}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
                  <span className="text-slate-400">Unique Code</span>
                  <span className="font-mono font-bold text-indigo-400 uppercase">{viewItem.item.code}</span>
                </div>
                {viewItem.type === "category" && viewItem.item.exams && (
                  <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
                    <span className="text-slate-400">Target Exam</span>
                    <span className="font-bold text-slate-200">{viewItem.item.exams.name}</span>
                  </div>
                )}
                <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
                  <span className="text-slate-400">Database ID</span>
                  <span className="font-mono text-[10px] text-slate-400 truncate max-w-[200px]">{viewItem.item.id}</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-400">Status</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold uppercase">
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
                  className="flex-1 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                >
                  <Edit2 size={13} /> Edit Item
                </button>
                <button
                  type="button"
                  onClick={() => setViewItem(null)}
                  className="px-4 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 font-bold text-xs cursor-pointer transition-all border border-white/[0.08]"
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
              className="absolute inset-0 bg-black/70 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm bg-[#0f172a] border border-white/[0.1] rounded-2xl p-6 shadow-2xl space-y-4 z-10 text-center text-white"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>

              <div className="space-y-1.5">
                <h4 className="text-sm font-bold text-white">Delete {deleteConfirmItem.type === "class" ? "Class" : "Category"}?</h4>
                <p className="text-xs text-slate-300 font-semibold">
                  "{deleteConfirmItem.name}" ({deleteConfirmItem.code})
                </p>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  If questions or student profiles are linked to this item, it will be safely deactivated to preserve existing records without breaking data integrity.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteConfirmItem(null)}
                  className="flex-1 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-slate-300 font-bold text-xs cursor-pointer transition-all border border-white/[0.08]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="flex-1 h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md shadow-rose-500/20 cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isDeleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
