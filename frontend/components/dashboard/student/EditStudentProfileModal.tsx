"use client";

import React, { useState, useEffect, useRef } from "react";
import { X, Upload, Loader2, User, Phone, School, MapPin, Calendar, BookOpen, Search, AlertCircle, Sparkles, Check, HelpCircle } from "lucide-react";
import toast from "react-hot-toast";
import { getProfileTaxonomies } from "@/lib/actions/taxonomy";

interface EditStudentProfileModalProps {
  profile: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditStudentProfileModal({
  profile,
  isOpen,
  onClose,
  onSuccess,
}: EditStudentProfileModalProps) {
  // Personal Info
  const [displayName, setDisplayName] = useState(profile.display_name || profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [gender, setGender] = useState(profile.gender || "");
  const [dob, setDob] = useState(profile.date_of_birth || "");
  const [city, setCity] = useState(profile.city || "");
  const [state, setState] = useState(profile.state || "");
  const [postalCode, setPostalCode] = useState(profile.postal_code || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url || null);

  // Academic details
  const [schoolName, setSchoolName] = useState(profile.student_profile?.school_name || "");
  const [schoolId, setSchoolId] = useState<string | null>(profile.student_profile?.school_id || null);
  const [rollNumber, setRollNumber] = useState(profile.student_profile?.roll_number || "");
  const [targetYear, setTargetYear] = useState(profile.student_profile?.target_academic_year || "2026");
  const [classId, setClassId] = useState(profile.student_profile?.class_id || "");
  const [boardId, setBoardId] = useState(profile.student_profile?.board_id || "");

  // Directory school reference (stored for display)
  const [selectedSchoolDetails, setSelectedSchoolDetails] = useState<any>(
    profile.student_profile?.schools ? profile.student_profile.schools : null
  );

  // School search overlay state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [manualEntryMode, setManualEntryMode] = useState(false);
  const [manualSchoolName, setManualSchoolName] = useState("");

  // Taxonomies
  const [classes, setClasses] = useState<any[]>([]);
  const [boards, setBoards] = useState<any[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load classes and boards taxonomies via secure server action
  useEffect(() => {
    if (!isOpen) return;
    async function loadTaxonomies() {
      try {
        const res = await getProfileTaxonomies();
        if (res.success) {
          if (res.classes) setClasses(res.classes);
          if (res.boards) setBoards(res.boards);
        } else if (res.error) {
          console.error("Error loading taxonomies:", res.error);
        }
      } catch (e) {
        console.error("Error loading taxonomies:", e);
      }
    }
    loadTaxonomies();
  }, [isOpen]);

  // Handle location-aware school search and suggestions
  const fetchSchools = async (queryText: string) => {
    setIsSearching(true);
    setSearchError(null);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const params = new URLSearchParams();
      if (queryText) params.set("q", queryText);
      if (postalCode) params.set("postalCode", postalCode);
      if (city) params.set("city", city);
      if (state) params.set("state", state);

      const res = await fetch(`/api/profile/schools/search?${params.toString()}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSearchResults(data.schools || []);
      } else {
        setSearchError(data.error || "Failed to load schools directory");
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        setSearchError("Failed to connect to search service");
      }
    } finally {
      if (controller === abortControllerRef.current) {
        setIsSearching(false);
      }
    }
  };

  // Debounced search trigger
  useEffect(() => {
    if (!isSearchOpen) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      fetchSchools(searchQuery);
    }, 250);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [searchQuery, isSearchOpen]);

  // Trigger search on initial modal open
  useEffect(() => {
    if (isSearchOpen) {
      setSearchQuery("");
      fetchSchools("");
    }
  }, [isSearchOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be under 5MB");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/profile/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to upload image");
      }

      setAvatarUrl(data.avatar_url);
      toast.success("Profile photo updated");
    } catch (err: any) {
      toast.error(err.message || "Upload error occurred");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSelectSchool = (school: any) => {
    setSchoolId(school.id);
    setSchoolName(school.name);
    setSelectedSchoolDetails(school);
    setIsSearchOpen(false);
    toast.success(`Linked school: ${school.name}`);
  };

  const handleSaveManualSchool = () => {
    if (!manualSchoolName.trim()) {
      toast.error("Please enter a school name");
      return;
    }
    setSchoolId(null);
    setSchoolName(manualSchoolName.trim());
    setSelectedSchoolDetails(null);
    setIsSearchOpen(false);
    setManualEntryMode(false);
    toast.success("School set manually");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!displayName.trim()) {
      toast.error("Full Name is required");
      return;
    }

    if (dob) {
      const today = new Date().toISOString().split("T")[0];
      if (dob > today) {
        toast.error("Date of birth cannot be in the future");
        return;
      }
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          phone,
          gender,
          date_of_birth: dob || null,
          city,
          state,
          postal_code: postalCode,
          avatar_url: avatarUrl,
          
          school_name: schoolName,
          school_id: schoolId,
          roll_number: rollNumber || null,
          target_academic_year: targetYear,
          class_id: classId || null,
          board_id: boardId || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update profile");
      }

      toast.success("Profile saved successfully");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Error saving profile updates");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in overflow-y-auto">
      {/* Redesigned Wider Modal Container (850-1100px) */}
      <div className="relative w-full max-w-4xl bg-white dark:bg-[#0b1329] border border-slate-205 dark:border-slate-800 rounded-3xl shadow-2xl animate-scale-in flex flex-col max-h-[calc(100vh-40px)] overflow-hidden">
        
        {/* Header Block */}
        <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <User className="text-indigo-500" size={20} />
              Edit Profile Settings
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Update your personal credentials and school academic targets.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 rounded-lg"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Body - NO VISIBLE SCROLLBAR */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto no-scrollbar p-6 sm:p-8 space-y-6">
          
          {/* Top Info Banner - Avatar photo */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/50 dark:border-slate-800/40">
            <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-indigo-650 flex items-center justify-center text-white font-bold text-lg shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <span>{displayName.slice(0, 2).toUpperCase()}</span>
              )}
              {isUploading && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                </div>
              )}
            </div>
            <div className="text-center sm:text-left space-y-1">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">Profile Photo</h4>
              <p className="text-[10px] text-slate-500">Supports JPG, PNG formats under 5MB size.</p>
              <div className="flex items-center gap-2 pt-0.5 justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                >
                  Upload File
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(null)}
                    className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/20 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Redesigned 2-Column Responsive Layout */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            
            {/* COLUMN 1: Personal & Location Details */}
            <div className="space-y-4">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-500 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                Personal Info & Address
              </h3>
              
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    placeholder="e.g. Rahul Karmakar"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Mobile Phone
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Gender
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  >
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    max={new Date().toISOString().split("T")[0]}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    City
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Kolkata"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    State
                  </label>
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="West Bengal"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Postal Code
                  </label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="700001"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* COLUMN 2: Academic Targets & School Search */}
            <div className="space-y-4">
              <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-500 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                School & Academic Profile
              </h3>

              {/* School / College Search Field Trigger */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  School / College Name
                </label>
                <div
                  onClick={() => setIsSearchOpen(true)}
                  className="w-full pl-3 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none hover:border-indigo-500 transition-colors cursor-pointer flex items-center justify-between"
                >
                  <div className="flex items-center gap-2 truncate">
                    <School className="text-slate-450 shrink-0" size={16} />
                    <span className={schoolName ? "text-slate-800 dark:text-slate-200" : "text-slate-400"}>
                      {schoolName || "Search or select school from directory..."}
                    </span>
                  </div>
                  <Search size={14} className="text-slate-400 shrink-0" />
                </div>
                {/* Visual badges for selection source */}
                {schoolName && (
                  <div className="pt-1.5 flex flex-wrap gap-1.5">
                    {schoolId ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-[9px] font-bold border border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                        <Check size={8} strokeWidth={3} />
                        Verified Directory School
                        {selectedSchoolDetails?.udise_code && ` (UDISE: ${selectedSchoolDetails.udise_code})`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 text-[9px] font-bold border border-amber-500/20 text-amber-600 dark:text-amber-400">
                        <HelpCircle size={8} />
                        Manually Entered
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Class Level
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  >
                    <option value="">Select Class</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Education Board
                  </label>
                  <select
                    value={boardId}
                    onChange={(e) => setBoardId(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  >
                    <option value="">Select Board</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="e.g. 23"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-808 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Target Academic Session
                  </label>
                  <select
                    value={targetYear}
                    onChange={(e) => setTargetYear(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  >
                    <option value="2025">2024 - 2025</option>
                    <option value="2026">2025 - 2026</option>
                    <option value="2027">2026 - 2027</option>
                    <option value="2028">2027 - 2028</option>
                  </select>
                </div>
              </div>
            </div>

          </div>

          {/* Bottom Action Footer */}
          <div className="flex items-center justify-end gap-3 pt-6 border-t border-slate-100 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-400 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-550 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-indigo-500/10 cursor-pointer flex items-center gap-2"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </button>
          </div>
        </form>
      </div>

      {/* ── SEARCH MODAL / COMMAND SEARCH INTERFACE ── */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="relative w-full max-w-lg bg-white dark:bg-[#090f20] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-scale-in">
            
            {/* Search Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <School className="text-indigo-500" size={18} />
                  Select Your School
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Suggestions are prioritized based on your address / PIN Code.
                </p>
              </div>
              <button
                onClick={() => {
                  setIsSearchOpen(false);
                  setManualEntryMode(false);
                }}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Manual Entry Fallback Form */}
            {manualEntryMode ? (
              <div className="p-6 space-y-4 flex-1 overflow-y-auto no-scrollbar">
                <div className="p-3.5 bg-indigo-500/5 rounded-xl border border-indigo-500/10 flex items-start gap-3">
                  <AlertCircle className="text-indigo-500 shrink-0 mt-0.5" size={16} />
                  <p className="text-xs text-slate-500 leading-relaxed">
                    If your school is not in the directory, you can enter the official name manually.
                  </p>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Manual School / College Name
                  </label>
                  <input
                    type="text"
                    value={manualSchoolName}
                    onChange={(e) => setManualSchoolName(e.target.value)}
                    placeholder="e.g. St. Xavier's Collegiate School"
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-855 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setManualEntryMode(false)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-655 dark:text-slate-400 font-bold text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Search Directory
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveManualSchool}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Confirm Name
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Search Input Box */}
                <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 shrink-0">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search school name, area or UDISE..."
                      className="w-full pl-9 pr-8 py-2.5 bg-white dark:bg-[#0e1730] border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500 transition-colors"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3 top-3.5 text-slate-450 hover:text-slate-600 dark:hover:text-slate-200 text-xs font-bold"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Search Results / Suggestion List */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-3 min-h-[250px] max-h-[40vh] space-y-1.5">
                  {isSearching ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-3">
                      <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                        {searchQuery ? "Searching directory..." : "Finding schools near you..."}
                      </span>
                    </div>
                  ) : searchError ? (
                    <div className="py-12 text-center space-y-2">
                      <AlertCircle className="mx-auto text-rose-500" size={24} />
                      <p className="text-xs text-rose-500 font-semibold">{searchError}</p>
                    </div>
                  ) : searchResults.length > 0 ? (
                    <>
                      <div className="px-2 pb-1">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                          {searchQuery ? "Search Results" : "Suggested Near You"}
                        </span>
                      </div>
                      {searchResults.map((school) => (
                        <div
                          key={school.id}
                          onClick={() => handleSelectSchool(school)}
                          className="w-full text-left p-3.5 rounded-xl border border-slate-100 dark:border-slate-800/40 hover:border-indigo-500/40 hover:bg-slate-50 dark:hover:bg-indigo-500/5 cursor-pointer transition-all duration-150 flex flex-col gap-0.5 group"
                        >
                          <span className="text-xs font-black text-slate-850 dark:text-slate-200 group-hover:text-indigo-650 dark:group-hover:text-indigo-300 transition-colors">
                            {school.name}
                          </span>
                          <span className="text-[10px] text-slate-450 font-semibold truncate leading-none">
                            {school.block || "Locality"} • {school.district} • {school.state}
                          </span>
                          <span className="text-[9px] text-slate-400 font-bold mt-1 tracking-wider leading-none">
                            PIN: {school.pin_code || "N/A"} {school.udise_code && `· UDISE: ${school.udise_code}`}
                          </span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="py-12 text-center space-y-2">
                      <p className="text-xs text-slate-500">No schools found in directory</p>
                    </div>
                  )}
                </div>

                {/* Footer Fallback option */}
                <div className="p-4 bg-slate-50 dark:bg-[#070b18] border-t border-slate-100 dark:border-slate-800 shrink-0 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500 font-semibold">
                    Can't find your school?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManualSchoolName(searchQuery);
                      setManualEntryMode(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500 text-indigo-500 hover:text-white border border-indigo-500/20 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Enter Manually
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
