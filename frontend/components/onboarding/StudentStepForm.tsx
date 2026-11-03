"use client";

import React, { useState, useEffect } from "react";
import {
  BookOpen,
  Building,
  Layers,
  MapPin,
  ArrowRight,
  Loader2,
  Check,
  ShieldCheck,
} from "lucide-react";
import { SchoolSearchInput, SchoolItem } from "@/components/ui/school-search-input";
import {
  saveStudentOnboardingData,
  getOnboardingTaxonomyAction,
  getDistrictsAction,
  StudentOnboardingData,
  TaxonomyItem,
  StateItem,
  DistrictItem,
  StreamItem,
} from "@/lib/auth/onboardingActions";
import toast from "react-hot-toast";

interface Props {
  onComplete: () => void;
  initialData?: Partial<StudentOnboardingData>;
}

export function StudentStepForm({ onComplete, initialData }: Props) {
  const [classes, setClasses] = useState<TaxonomyItem[]>([]);
  const [boards, setBoards] = useState<TaxonomyItem[]>([]);
  const [states, setStates] = useState<StateItem[]>([]);
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [allStreams, setAllStreams] = useState<StreamItem[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [selectedClassId, setSelectedClassId] = useState<string>(initialData?.classId || "");
  const [className, setClassName] = useState<string>(initialData?.className || "");
  const [selectedBoardId, setSelectedBoardId] = useState<string>(initialData?.boardId || "");
  const [stream, setStream] = useState<string>(initialData?.stream || "");
  const [schoolName, setSchoolName] = useState(initialData?.schoolName || "");
  const [schoolId, setSchoolId] = useState<string | null>(initialData?.schoolId || null);
  const [selectedSchool, setSelectedSchool] = useState<SchoolItem | null>(null);
  const [state, setState] = useState(initialData?.state || "");
  const [district, setDistrict] = useState(initialData?.district || "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadTaxonomy() {
      setIsLoadingTaxonomy(true);
      const res = await getOnboardingTaxonomyAction();
      if (!mounted) return;

      if (res.success && res.data) {
        const loadedClasses = res.data.classes || [];
        const loadedBoards = res.data.boards || [];
        const loadedStates = res.data.states || [];
        const loadedStreams = res.data.streams || [];

        setClasses(loadedClasses);
        setBoards(loadedBoards);
        setStates(loadedStates);
        setAllStreams(loadedStreams);

        // Select initial class or default to Class 10 (as featured in reference design)
        let activeClassId = selectedClassId;
        if (!activeClassId && loadedClasses.length > 0) {
          const defaultClass =
            loadedClasses.find((c) => c.name.toLowerCase() === "class 10") ||
            loadedClasses.find((c) => c.name.toLowerCase().includes("10")) ||
            loadedClasses[0];
          activeClassId = defaultClass.id;
          setSelectedClassId(defaultClass.id);
          setClassName(defaultClass.name);
        }

        // Select initial board or default to CBSE
        if (!selectedBoardId && loadedBoards.length > 0) {
          const defaultBoard =
            loadedBoards.find((b) => b.code?.toUpperCase() === "CBSE") || loadedBoards[0];
          setSelectedBoardId(defaultBoard.id);
        }

        // Select initial state or default to West Bengal
        let activeStateName = initialData?.state || state;
        if (!activeStateName && loadedStates.length > 0) {
          const defaultState =
            loadedStates.find((s) => s.name.toLowerCase().includes("west bengal")) ||
            loadedStates[0];
          activeStateName = defaultState.name;
        }
        setState(activeStateName);

        // Set initial stream based on selected class
        const currentClass = loadedClasses.find((c) => c.id === activeClassId);
        const sortOrder = currentClass?.sort_order ?? 10;
        const matchingStreams = loadedStreams.filter((s) => {
          const min = s.min_class_sort_order ?? 1;
          const max = s.max_class_sort_order ?? 12;
          return sortOrder >= min && sortOrder <= max;
        });

        if (!stream) {
          if (matchingStreams.length > 0) {
            setStream(matchingStreams[0].name);
          } else if (loadedStreams.length > 0) {
            setStream(loadedStreams[0].name);
          }
        }

        // Load districts for selected state from PostgreSQL
        if (activeStateName) {
          const distRes = await getDistrictsAction(undefined, activeStateName);
          if (mounted && distRes.success && distRes.data) {
            setDistricts(distRes.data);
            if (!initialData?.district && distRes.data.length > 0) {
              const defaultDist =
                distRes.data.find((d) => d.name.toUpperCase() === "HOWRAH") ||
                distRes.data[0];
              setDistrict(defaultDist.name);
            }
          }
        }
      } else {
        toast.error("Failed to load academic options. Please refresh.");
      }
      setIsLoadingTaxonomy(false);
    }

    loadTaxonomy();
    return () => {
      mounted = false;
    };
  }, []);

  const handleClassSelect = (cls: TaxonomyItem) => {
    setSelectedClassId(cls.id);
    setClassName(cls.name);

    // Filter available streams for the chosen class
    const sortOrder = cls.sort_order ?? parseInt(cls.name.replace(/\D/g, ""), 10);
    const matchingStreams = allStreams.filter((s) => {
      const min = s.min_class_sort_order ?? 1;
      const max = s.max_class_sort_order ?? 12;
      return sortOrder >= min && sortOrder <= max;
    });

    if (matchingStreams.length > 0) {
      const isCurrentStreamValid = matchingStreams.some((s) => s.name === stream);
      if (!isCurrentStreamValid) {
        setStream(matchingStreams[0].name);
      }
    }
  };

  const handleSchoolSelect = (school: SchoolItem | null) => {
    if (school) {
      setSchoolName(school.name);
      setSchoolId(school.id);
      setSelectedSchool(school);
      if (school.district) setDistrict(school.district);
      if (school.state) setState(school.state);
    } else {
      setSchoolId(null);
      setSelectedSchool(null);
    }
  };

  const handleStateChange = async (newStateName: string) => {
    setState(newStateName);
    handleSchoolSelect(null);

    // Cascading fetch: retrieve districts for newly selected state from PostgreSQL
    const distRes = await getDistrictsAction(undefined, newStateName);
    if (distRes.success && distRes.data) {
      setDistricts(distRes.data);
      if (distRes.data.length > 0) {
        setDistrict(distRes.data[0].name);
      } else {
        setDistrict("");
      }
    } else {
      setDistricts([]);
      setDistrict("");
    }
  };

  const handleDistrictChange = (newDistrict: string) => {
    setDistrict(newDistrict);
    // Clear school selection when district changes to preserve geographical relevancy
    handleSchoolSelect(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedClassId) {
      toast.error("Please select your current class / grade.");
      return;
    }

    if (!selectedBoardId) {
      toast.error("Please select your education board.");
      return;
    }

    if (!schoolName.trim()) {
      toast.error("Please enter or select your school / college name.");
      return;
    }

    setIsSubmitting(true);
    const toastId = toast.loading("Saving your academic profile...");

    const res = await saveStudentOnboardingData({
      className,
      classId: selectedClassId,
      boardId: selectedBoardId,
      stream,
      schoolName: schoolName.trim(),
      schoolId: schoolId,
      state,
      district: district.trim(),
      targetAcademicYear: new Date().getFullYear().toString(),
    });

    setIsSubmitting(false);

    if (res.success) {
      toast.success("Academic details saved successfully!", { id: toastId });
      onComplete();
    } else {
      toast.error(res.error || "Failed to save academic profile.", { id: toastId });
    }
  };

  if (isLoadingTaxonomy) {
    return (
      <div className="py-16 flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-8 h-8 text-[#6547F5] dark:text-indigo-400 animate-spin" />
        <p className="text-xs text-[#68718B] dark:text-slate-400">Loading verified academic classes & boards...</p>
      </div>
    );
  }

  // Filter streams by selected class
  const activeClass = classes.find((c) => c.id === selectedClassId);
  const activeSortOrder = activeClass?.sort_order ?? 10;
  const filteredStreams = allStreams.filter((s) => {
    const min = s.min_class_sort_order ?? 1;
    const max = s.max_class_sort_order ?? 12;
    return activeSortOrder >= min && activeSortOrder <= max;
  });
  const displayStreams = filteredStreams.length > 0 ? filteredStreams : allStreams;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-left">
      {/* Form Section Header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#F0EEFF] dark:bg-indigo-950/60 text-[#6547F5] dark:text-indigo-400 flex items-center justify-center shrink-0 border border-[#DDD6FE] dark:border-indigo-800/80">
          <BookOpen className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-[#151B36] dark:text-white tracking-tight">
            Student Academic Information
          </h3>
          <p className="text-xs sm:text-[13px] text-[#68718B] dark:text-slate-400 mt-0.5">
            Select your class, board, and school details from our verified database.
          </p>
        </div>
      </div>

      {/* 1. Class / Grade Selection */}
      <div className="space-y-2.5">
        <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
          Current Class / Grade <span className="text-red-500 font-bold">*</span>
        </label>
        {/* 4-column desktop / 2-column mobile class grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {classes.map((c) => {
            const isSelected = selectedClassId === c.id;
            return (
              <button
                type="button"
                key={c.id}
                onClick={() => handleClassSelect(c)}
                className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all text-center flex items-center justify-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? "bg-[#6547F5] text-white shadow-md shadow-[#6547F5]/25 border-transparent font-bold"
                    : "bg-white dark:bg-slate-900 hover:bg-[#F8F9FE] dark:hover:bg-slate-800/80 border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 text-[#151B36] dark:text-slate-200"
                }`}
              >
                <span>{c.name}</span>
                {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Board & Stream Grid (2 Columns on Desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Education Board Dropdown */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Education Board <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <Building className="w-4 h-4" />
            </div>
            <select
              value={selectedBoardId}
              onChange={(e) => setSelectedBoardId(e.target.value)}
              className="w-full h-[50px] pl-11 pr-10 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs"
            >
              {boards.map((b) => (
                <option key={b.id} value={b.id} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
            <div className="absolute right-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        {/* Academic Stream / Track Dropdown */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            Academic Stream / Track
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <Layers className="w-4 h-4" />
            </div>
            <select
              value={stream}
              onChange={(e) => setStream(e.target.value)}
              className="w-full h-[50px] pl-11 pr-10 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs"
            >
              {displayStreams.map((opt) => (
                <option key={opt.id} value={opt.name} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                  {opt.name}
                </option>
              ))}
            </select>
            <div className="absolute right-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* 3. State & District Grid (2 Columns on Desktop) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* State Dropdown */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            State <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <MapPin className="w-4 h-4" />
            </div>
            <select
              value={state}
              onChange={(e) => handleStateChange(e.target.value)}
              className="w-full h-[50px] pl-11 pr-10 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs"
            >
              {states.map((st) => (
                <option key={st.id} value={st.name} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                  {st.name}
                </option>
              ))}
            </select>
            <div className="absolute right-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>

        {/* City / District Dropdown */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#151B36] dark:text-slate-200 tracking-tight">
            City / District <span className="text-red-500 font-bold">*</span>
          </label>
          <div className="relative flex items-center">
            <div className="absolute left-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
              <Building className="w-4 h-4" />
            </div>
            {districts.length > 0 ? (
              <select
                value={district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                className="w-full h-[50px] pl-11 pr-10 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 focus:outline-none transition-all cursor-pointer appearance-none shadow-xs uppercase"
              >
                {districts.map((dist) => (
                  <option key={dist.id} value={dist.name} className="bg-white dark:bg-slate-900 text-[#151B36] dark:text-slate-100 py-2">
                    {dist.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                placeholder="Enter city or district..."
                className="w-full h-[50px] pl-11 pr-4 bg-white dark:bg-[#0E1322] border border-[#E7E9F2] dark:border-slate-800 hover:border-[#DDD6FE] dark:hover:border-slate-700 focus:border-[#6547F5] focus:ring-2 focus:ring-[#6547F5]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#151B36] dark:text-slate-100 placeholder:text-[#8E95A9] dark:placeholder:text-slate-500 focus:outline-none transition-all shadow-xs"
              />
            )}
            {districts.length > 0 && (
              <div className="absolute right-3.5 pointer-events-none text-[#8E95A9] dark:text-slate-500">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. School Search Input with Verified School Card */}
      <div>
        <SchoolSearchInput
          label="School / Institution Name"
          required
          value={schoolName}
          onChange={(val) => setSchoolName(val)}
          onSelectSchool={handleSchoolSelect}
          selectedSchool={selectedSchool}
          district={district}
          state={state}
          placeholder="Search school name (e.g. ANTILA ANCHAL)..."
        />
      </div>

      {/* 5. Primary Save & Continue Button */}
      <div className="pt-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-4 px-6 bg-gradient-to-r from-[#6547F5] to-[#7C3AED] hover:from-[#5A3EE0] hover:to-[#6D28D9] disabled:opacity-60 text-white font-bold text-sm sm:text-base rounded-xl shadow-lg shadow-[#6547F5]/25 flex items-center justify-center gap-2 transition-all transform active:scale-[0.99] cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Saving Profile...</span>
            </>
          ) : (
            <>
              <span>Save & Continue to Step 3</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>

        {/* Database Verification Assurance */}
        <div className="mt-3.5 flex items-center justify-center gap-1.5 text-xs text-[#68718B] dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#16A36A] dark:text-emerald-400" />
          <span>Connected to database taxonomy with verified school directory records.</span>
        </div>
      </div>
    </form>
  );
}
