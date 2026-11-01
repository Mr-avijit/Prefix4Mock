"use client";

import React, { useState, useEffect } from "react";
import { 
  X, 
  Plus, 
  Edit2, 
  Trash2, 
  Search, 
  FolderClosed, 
  Save, 
  ArrowRight,
  PlusCircle,
  Tag,
  AlertTriangle,
  History,
  FolderTree,
  Loader2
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

export default function TaxonomyModal({
  isOpen,
  onClose,
  onRefreshMetadata,
  metadata
}: TaxonomyModalProps) {
  // --- States ---
  const [itemType, setItemType] = useState<"class" | "category">("class");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [examId, setExamId] = useState(""); // Needed for Category (Aspirants)
  
  const [searchQuery, setSearchQuery] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListLoading, setIsListLoading] = useState(false);

  // Lists fetched from DB
  const [dbClasses, setDbClasses] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [dbExamCategories, setDbExamCategories] = useState<Array<{ id: string; name: string; code: string; exam_id: string }>>([]);

  // Session tracking for "Recently Added" items (shows green badges)
  const [recentItems, setRecentItems] = useState<Set<string>>(new Set());

  // Subject Slider Panel States
  const [sliderOpen, setSliderOpen] = useState(false);
  const [sliderItem, setSliderItem] = useState<{ id: string; name: string; type: "class" | "category" } | null>(null);
  const [linkedSubjects, setLinkedSubjects] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");

  // Load existing classes & categories from database
  const loadTaxonomyLists = async () => {
    setIsListLoading(true);
    try {
      const res = await getQuestionMetadata();
      if (res.success) {
        setDbClasses(res.classes || []);
        // Need to cast or fetch exam_categories directly.
        // If metadata doesn't contain exam_categories, fallback to custom list or read it
        setDbExamCategories((res as any).examCategories || res.exams || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsListLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadTaxonomyLists();
    }
  }, [isOpen]);

  // Read linked subjects from Local Storage on slider open
  useEffect(() => {
    if (sliderItem) {
      const key = `linked_subjects_${sliderItem.type}_${sliderItem.id}`;
      const saved = localStorage.getItem(key);
      if (saved) {
        try {
          const parsedIds: string[] = JSON.parse(saved);
          const matched = parsedIds.map(id => {
            const sub = metadata.subjects.find(s => s.id === id);
            return sub ? { id: sub.id, name: sub.name } : null;
          }).filter(Boolean) as Array<{ id: string; name: string }>;
          setLinkedSubjects(matched);
        } catch {
          setLinkedSubjects([]);
        }
      } else {
        setLinkedSubjects([]);
      }
    }
  }, [sliderItem, metadata.subjects]);

  // Generate suggested Code based on Name
  useEffect(() => {
    if (name && !editId) {
      const clean = name.trim().toUpperCase().replace(/[^A-Z0-9]/g, "-").slice(0, 10);
      setCode(clean);
    }
  }, [name, editId]);

  // --- CRUD HANDLERS ---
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
            toast.success("Class updated successfully!");
            setEditId(null);
          } else {
            toast.error(res.error || "Failed to update Class.");
          }
        } else {
          const res = await createClass(name.trim(), code.trim());
          if (res.success && res.class) {
            toast.success("Class created successfully!");
            setRecentItems(prev => new Set(prev).add(res.class.id));
          } else {
            toast.error(res.error || "Failed to create Class.");
          }
        }
      } else {
        // Category (Exam Category)
        if (editId) {
          const res = await updateExamCategory(editId, name.trim(), code.trim(), examId);
          if (res.success) {
            toast.success("Category updated successfully!");
            setEditId(null);
          } else {
            toast.error(res.error || "Failed to update Category.");
          }
        } else {
          const res = await createExamCategory(name.trim(), code.trim(), examId);
          if (res.success && res.examCategory) {
            toast.success("Category created successfully!");
            setRecentItems(prev => new Set(prev).add(res.examCategory.id));
          } else {
            toast.error(res.error || "Failed to create Category.");
          }
        }
      }

      // Reset Form fields
      setName("");
      setCode("");
      setExamId("");
      loadTaxonomyLists();
      onRefreshMetadata(); // Refresh dropdowns in main view
    } catch (err: any) {
      toast.error(err.message || "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditInit = (item: any) => {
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

  const handleDeleteTaxonomy = async (id: string) => {
    if (!confirm("Are you sure you want to delete this taxonomy item? All linked question mappings might be affected.")) {
      return;
    }

    try {
      if (itemType === "class") {
        const res = await deleteClass(id);
        if (res.success) {
          toast.success("Class successfully deleted.");
          loadTaxonomyLists();
          onRefreshMetadata();
        } else {
          toast.error(res.error || "Failed to delete class.");
        }
      } else {
        const res = await deleteExamCategory(id);
        if (res.success) {
          toast.success("Category successfully deleted.");
          loadTaxonomyLists();
          onRefreshMetadata();
        } else {
          toast.error(res.error || "Failed to delete Category.");
        }
      }
    } catch (err) {
      toast.error("Failed to delete item.");
    }
  };

  // --- SUBJECT LINKER SLIDER HANDLERS ---
  const handleOpenSubjectSlider = (item: any) => {
    setSliderItem({
      id: item.id,
      name: item.name,
      type: itemType
    });
    setSliderOpen(true);
    setSelectedSubjectId("");
  };

  const handleLinkSubject = () => {
    if (!selectedSubjectId) return;
    const isAlreadyLinked = linkedSubjects.some(s => s.id === selectedSubjectId);
    if (isAlreadyLinked) {
      toast.error("Subject is already linked.");
      return;
    }

    const matched = metadata.subjects.find(s => s.id === selectedSubjectId);
    if (matched) {
      setLinkedSubjects(prev => [...prev, { id: matched.id, name: matched.name }]);
    }
    setSelectedSubjectId("");
  };

  const handleUnlinkSubject = (index: number) => {
    setLinkedSubjects(prev => prev.filter((_, i) => i !== index));
  };

  const handleSaveLinkedSubjects = () => {
    if (!sliderItem) return;
    const key = `linked_subjects_${sliderItem.type}_${sliderItem.id}`;
    const subjectIds = linkedSubjects.map(s => s.id);
    localStorage.setItem(key, JSON.stringify(subjectIds));
    toast.success("Linked subjects updated successfully!");
    
    // Trigger list reload to show updated subject badges
    loadTaxonomyLists();
  };

  const getSavedSubjectsListCount = (itemId: string, type: "class" | "category") => {
    const key = `linked_subjects_${type}_${itemId}`;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const ids: string[] = JSON.parse(saved);
        return ids.map(id => metadata.subjects.find(s => s.id === id)?.name).filter(Boolean) as string[];
      } catch {
        return [];
      }
    }
    return [];
  };

  // Search filter list
  const filteredList = (itemType === "class" ? dbClasses : dbExamCategories).filter(item =>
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
        className="fixed inset-0 bg-slate-955/70 backdrop-blur-xs transition-opacity duration-200"
      />

      {/* Modal Split-Layout Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 15 }}
        className="relative w-full max-w-5xl h-[calc(100vh-40px)] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 flex flex-col shadow-2xl z-10 overflow-hidden"
      >
        
        {/* Split Container */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 relative">
          
          {/* ================= LEFT SECTION: FORM ================= */}
          <div className="w-full md:w-5/12 p-5 sm:p-6 border-r border-slate-100 dark:border-slate-900/60 flex flex-col justify-between overflow-y-auto no-scrollbar shrink-0">
            
            {/* Header info */}
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-500/10 rounded-xl text-indigo-550 dark:text-indigo-400">
                  <FolderTree size={20} />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold dark:text-white leading-tight">
                    Add Taxonomy
                  </h3>
                  <p className="text-[10px] sm:text-xs text-slate-400 dark:text-slate-500">
                    Create new classes or competitive category groups.
                  </p>
                </div>
              </div>

              {/* Form Toggles */}
              <div className="space-y-1.5 pt-2">
                <label className="block text-[10px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider select-none">
                  Item Type
                </label>
                <div className="relative grid grid-cols-2 p-1 bg-slate-100 dark:bg-slate-900/60 rounded-xl z-0 border border-slate-200/40 dark:border-slate-800/40">
                  {/* Sliding Overlay Indicator */}
                  <motion.div
                    className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white dark:bg-slate-950 rounded-lg shadow-sm z-0 border dark:border-slate-800"
                    animate={{ x: itemType === "class" ? 0 : "100%" }}
                    transition={{ type: "spring", stiffness: 350, damping: 30 }}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setItemType("class");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex flex-col items-center justify-center py-1.5 rounded-lg cursor-pointer ${
                      itemType === "class" ? "text-indigo-600 dark:text-indigo-400 font-extrabold" : "text-slate-450 font-bold"
                    }`}
                  >
                    <span className="text-[11px] uppercase tracking-wide">Class</span>
                    <span className="text-[7.5px] opacity-80 block font-semibold leading-none">For Students</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setItemType("category");
                      handleCancelEdit();
                    }}
                    className={`relative z-10 flex flex-col items-center justify-center py-1.5 rounded-lg cursor-pointer ${
                      itemType === "category" ? "text-indigo-600 dark:text-indigo-400 font-extrabold" : "text-slate-450 font-bold"
                    }`}
                  >
                    <span className="text-[11px] uppercase tracking-wide">Category</span>
                    <span className="text-[7.5px] opacity-80 block font-semibold leading-none">For Aspirants</span>
                  </button>
                </div>
              </div>

              {/* Input: Name */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-455 dark:text-slate-500 uppercase tracking-wider">
                  Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  required
                  placeholder={itemType === "class" ? "e.g., CLASS 10" : "e.g., JEE MAIN"}
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-white font-bold placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Input: Code */}
              <div className="space-y-1.5">
                <label className="block text-[10px] font-black text-slate-455 dark:text-slate-500 uppercase tracking-wider">
                  Unique Code
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, "-"))}
                  required
                  placeholder={itemType === "class" ? "e.g., C10" : "e.g., JEE"}
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-white font-black placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 uppercase"
                />
              </div>

              {/* Exam Parent mapping (only for Category) */}
              {itemType === "category" && (
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-455 dark:text-slate-500 uppercase tracking-wider">
                    Target Exam Group
                  </label>
                  <select
                    value={examId}
                    onChange={(e) => setExamId(e.target.value)}
                    required
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer font-bold"
                  >
                    <option value="" disabled>Select Target Exam...</option>
                    {metadata.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>{ex.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Save Form Actions */}
            <div className="pt-6 flex gap-2.5">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 h-9 bg-indigo-600 hover:bg-indigo-700 text-white py-1.5 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : editId ? (
                  <Save className="w-3.5 h-3.5" />
                ) : (
                  <PlusCircle className="w-3.5 h-3.5" />
                )}
                {editId ? "Update Item" : "Add Item"}
              </button>
              {editId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="px-4 h-9 text-xs font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                >
                  Cancel
                </button>
              )}
            </div>

          </div>

          {/* ================= RIGHT SECTION: LIST PREVIEW ================= */}
          <div className="flex-1 p-5 sm:p-6 bg-slate-50/50 dark:bg-slate-900/10 flex flex-col min-h-0 overflow-hidden relative select-text">
            
            {/* Close Button (top right corner of modal layout) */}
            <button
              onClick={onClose}
              className="absolute top-5 right-5 p-1.5 rounded-lg hover:bg-slate-150 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-650 transition-all cursor-pointer z-10"
              title="Close Modal"
            >
              <X size={15} />
            </button>

            {/* Session Recents Panel */}
            <div className="mb-4 shrink-0">
              <label className="block text-[10px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5 select-none">
                <History className="w-3.5 h-3.5 text-orange-500" />
                Recently Added (Session)
              </label>
              
              <div className="flex flex-wrap gap-2 min-h-[34px] p-2 bg-slate-100/50 dark:bg-slate-950/40 border border-slate-200/40 dark:border-slate-800/40 rounded-xl content-center">
                {recentItems.size === 0 ? (
                  <span className="text-[10px] text-slate-400 italic font-medium px-2 py-0.5 select-none">
                    No items added this session.
                  </span>
                ) : (
                  Array.from(recentItems).map(id => {
                    const matched = (itemType === "class" ? dbClasses : dbExamCategories).find(x => x.id === id);
                    if (!matched) return null;
                    return (
                      <span
                        key={id}
                        className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-605 dark:text-emerald-400 border border-emerald-500/20 text-[9.5px] font-black tracking-wider flex items-center gap-1.5 animate-in fade-in duration-300 shadow-xs"
                      >
                        {matched.name}
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            {/* Existing List Wrapper */}
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-3 shrink-0 gap-3 select-none">
                <label className="block text-[10px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-wider">
                  Existing {itemType === "class" ? "Classes" : "Categories"}
                  <span className="ml-1.5 px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-extrabold border border-indigo-550/15">
                    {filteredList.length}
                  </span>
                </label>
                
                {/* Inline Search */}
                <div className="relative w-36 sm:w-44">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3 h-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search list..."
                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg pl-7 pr-2 py-1 text-[10.5px] font-bold text-slate-750 dark:text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Items Card List Grid */}
              <div className="flex-1 overflow-y-auto pr-1 flex flex-wrap content-start gap-2.5 no-scrollbar min-h-[200px]">
                {isListLoading ? (
                  <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs py-12 gap-2 select-none">
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-550" />
                    <span>Syncing database taxonomy...</span>
                  </div>
                ) : filteredList.length === 0 ? (
                  <div className="w-full text-center py-12 text-slate-400 text-xs italic select-none">
                    No taxonomy items found.
                  </div>
                ) : (
                  filteredList.map((item) => {
                    const subjects = getSavedSubjectsListCount(item.id, itemType);
                    
                    return (
                      <div
                        key={item.id}
                        className="group relative w-[calc(50%-5px)] sm:w-[calc(33.33%-7px)] p-3 border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-950 rounded-xl shadow-xs transition-all duration-200 flex flex-col justify-between min-h-[64px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 justify-between">
                            <span className="text-[11.5px] font-black text-slate-800 dark:text-white truncate block">
                              {item.name}
                            </span>
                            {recentItems.has(item.id) && (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            )}
                          </div>
                          
                          {/* Code sub-badge */}
                          <span className="text-[8.5px] text-slate-455 dark:text-slate-500 font-extrabold uppercase mt-0.5 block leading-none">
                            Code: {item.code}
                          </span>
                        </div>

                        {/* Linked subjects pills preview */}
                        <div className="flex flex-wrap gap-1 mt-2.5 shrink-0">
                          {subjects.length > 0 ? (
                            subjects.slice(0, 2).map((sub, i) => (
                              <span
                                key={i}
                                className="px-1 rounded bg-slate-100 dark:bg-slate-900 border border-transparent text-[8px] font-bold text-slate-550 dark:text-slate-400 truncate max-w-[55px] block capitalize"
                              >
                                {sub}
                              </span>
                            ))
                          ) : (
                            <span className="text-[8.5px] text-slate-400 italic font-semibold select-none">
                              No subjects linked
                            </span>
                          )}
                          {subjects.length > 2 && (
                            <span className="text-[8.5px] text-slate-400 font-bold select-none">
                              +{subjects.length - 2}
                            </span>
                          )}
                        </div>

                        {/* Hover overlay actions */}
                        <div className="absolute inset-0 flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 bg-slate-955/20 dark:bg-black/35 backdrop-blur-[1.5px] rounded-xl select-none">
                          <button
                            onClick={() => handleOpenSubjectSlider(item)}
                            title="Add Subject Linkings"
                            className="p-1 rounded-md bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-900/40 dark:text-blue-400 hover:scale-105 transition-all cursor-pointer shadow-sm border border-transparent hover:border-blue-205"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
                          </button>
                          
                          <button
                            onClick={() => handleEditInit(item)}
                            title="Edit Name & Code"
                            className="p-1 rounded-md bg-indigo-55/10 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:text-indigo-400 hover:scale-105 transition-all cursor-pointer shadow-sm border border-transparent hover:border-indigo-205"
                          >
                            <Edit2 size={13} />
                          </button>

                          <button
                            onClick={() => handleDeleteTaxonomy(item.id)}
                            title="Delete"
                            className="p-1 rounded-md bg-rose-55/10 text-rose-600 hover:bg-rose-100 dark:bg-rose-900/40 dark:text-rose-400 hover:scale-105 transition-all cursor-pointer shadow-sm border border-transparent hover:border-rose-205"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Slider Panel for Adding Subjects (Scoped dynamically) */}
            <AnimatePresence>
              {sliderOpen && sliderItem && (
                <motion.div
                  initial={{ x: "100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "100%" }}
                  transition={{ type: "spring", stiffness: 300, damping: 28 }}
                  className="absolute inset-y-0 right-0 z-20 w-80 bg-white dark:bg-slate-950 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
                >
                  {/* Slider Header */}
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-850 flex items-center justify-between bg-slate-55/50 dark:bg-slate-900/50 shrink-0">
                    <div className="flex items-center gap-2 overflow-hidden select-none">
                      <Tag size={14} className="text-purple-600" />
                      <span className="text-xs font-black text-slate-800 dark:text-white truncate">
                        {sliderItem.name}
                      </span>
                    </div>
                    
                    <button
                      onClick={() => setSliderOpen(false)}
                      className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-655 dark:hover:text-white transition-colors cursor-pointer"
                      title="Back"
                    >
                      <ArrowRight size={15} />
                    </button>
                  </div>

                  {/* Slider Form */}
                  <div className="p-4 border-b border-slate-100 dark:border-slate-850 space-y-2 shrink-0">
                    <label className="block text-[10px] font-black text-slate-450 dark:text-slate-550 uppercase tracking-wider select-none">
                      Link Subject
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={selectedSubjectId}
                        onChange={(e) => setSelectedSubjectId(e.target.value)}
                        className="flex-1 h-8 px-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer font-bold"
                      >
                        <option value="" disabled>Select Subject...</option>
                        {metadata.subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>{sub.name}</option>
                        ))}
                      </select>
                      <button
                        onClick={handleLinkSubject}
                        className="w-8 h-8 flex items-center justify-center bg-purple-600 hover:bg-purple-750 text-white rounded-lg transition-colors cursor-pointer shrink-0"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>

                  {/* Slider List */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar content-start">
                    <label className="block text-[10px] font-black text-slate-450 dark:text-slate-550 uppercase tracking-wider select-none">
                      Linked Subjects ({linkedSubjects.length})
                    </label>
                    
                    <div className="flex flex-wrap gap-2 content-start">
                      {linkedSubjects.length === 0 ? (
                        <div className="w-full text-center py-12 text-slate-400 text-xs italic select-none">
                          No subjects linked yet.
                        </div>
                      ) : (
                        linkedSubjects.map((sub, index) => (
                          <div
                            key={sub.id}
                            className="group/pill relative px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-[10.5px] font-bold text-slate-650 dark:text-slate-350 shadow-xs flex items-center gap-1.5 transition-all select-none"
                          >
                            <span className="truncate max-w-[150px] capitalize">{sub.name}</span>
                            <button
                              onClick={() => handleUnlinkSubject(index)}
                              className="p-0.5 rounded-full text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-all cursor-pointer"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Slider Actions Footer */}
                  <div className="p-4 border-t border-slate-100 dark:border-slate-850 bg-slate-50 dark:bg-slate-900/50 shrink-0 select-none">
                    <button
                      onClick={handleSaveLinkedSubjects}
                      className="w-full py-2 bg-indigo-650 hover:bg-indigo-750 text-white rounded-lg font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save size={13} />
                      Save Linkings
                    </button>
                  </div>

                </motion.div>
              )}
            </AnimatePresence>

          </div>

        </div>

      </motion.div>
    </div>
  );
}
