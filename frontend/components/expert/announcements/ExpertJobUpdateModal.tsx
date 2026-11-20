"use client";

import React, { useState, useEffect } from "react";
import {
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  GraduationCap,
  Globe,
  FileText,
  Send,
  Save,
  Eye,
  X,
  Info,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Users,
  Clock,
  ExternalLink,
  ShieldCheck,
  Layers,
  Sparkles,
  UploadCloud,
  Loader2,
} from "lucide-react";
import {
  AnnouncementItem,
  JobDetails,
  CreateJobUpdateInput,
  OpportunityType,
  JobSector,
  JobFunctionalType,
  ApplicationMode,
  AudienceType,
} from "@/types/announcements";
import {
  createExpertJobUpdate,
  updateExpertJobUpdate,
} from "@/lib/actions/announcements";
import { AnnouncementStorageService } from "@/lib/services/announcement-storage.service";
import toast from "react-hot-toast";

interface ExpertJobUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialItem?: AnnouncementItem | null;
  taxonomy: {
    classes: { id: string; name: string; code: string }[];
    exams: { id: string; name: string; code: string; type: string }[];
  };
}

export default function ExpertJobUpdateModal({
  isOpen,
  onClose,
  onSuccess,
  initialItem,
  taxonomy,
}: ExpertJobUpdateModalProps) {
  const [activeTab, setActiveTab] = useState<"form" | "preview">("form");

  // Section A: Opportunity Info
  const [jobTitle, setJobTitle] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [opportunityType, setOpportunityType] = useState<OpportunityType>("job");
  const [jobSector, setJobSector] = useState<JobSector>("government");
  const [jobType, setJobType] = useState<JobFunctionalType | "">("teaching");
  const [location, setLocation] = useState("All India");
  const [totalVacancies, setTotalVacancies] = useState<string>("");

  // Section B: Eligibility & Compensation
  const [qualificationSummary, setQualificationSummary] = useState("");
  const [ageLimit, setAgeLimit] = useState("");
  const [salaryPayScale, setSalaryPayScale] = useState("");

  // Section C: Application & Deadlines
  const [applicationMode, setApplicationMode] = useState<ApplicationMode>("online");
  const [applicationStartDate, setApplicationStartDate] = useState("");
  const [applicationDeadline, setApplicationDeadline] = useState("");
  const [officialApplicationUrl, setOfficialApplicationUrl] = useState("");
  const [officialNotificationUrl, setOfficialNotificationUrl] = useState("");
  const [sourceReferenceUrl, setSourceReferenceUrl] = useState("");

  // Section D: Description
  const [jobDescription, setJobDescription] = useState("");

  // Targeting & Discussions
  const [audienceType, setAudienceType] = useState<AudienceType>("all");
  const [targetId, setTargetId] = useState("");
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [reactionsEnabled, setReactionsEnabled] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialItem) {
      const jd = initialItem.job_details;
      setJobTitle(jd?.job_title || initialItem.title || "");
      setOrganizationName(jd?.organization_name || "");
      setOpportunityType(jd?.opportunity_type || "job");
      setJobSector(jd?.job_sector || "government");
      setJobType(jd?.job_type || "");
      setLocation(jd?.location || "All India");
      setTotalVacancies(jd?.total_vacancies !== undefined && jd?.total_vacancies !== null ? String(jd.total_vacancies) : "");

      setQualificationSummary(jd?.qualification_summary || "");
      setAgeLimit(jd?.age_limit || "");
      setSalaryPayScale(jd?.salary_pay_scale || "");

      setApplicationMode(jd?.application_mode || "online");
      setApplicationStartDate(
        jd?.application_start_date ? new Date(jd.application_start_date).toISOString().slice(0, 16) : ""
      );
      setApplicationDeadline(
        jd?.application_deadline
          ? new Date(jd.application_deadline).toISOString().slice(0, 16)
          : initialItem.expires_at
          ? new Date(initialItem.expires_at).toISOString().slice(0, 16)
          : ""
      );
      setOfficialApplicationUrl(jd?.official_application_url || "");
      setOfficialNotificationUrl(jd?.official_notification_url || "");
      setSourceReferenceUrl(jd?.source_reference_url || "");

      setJobDescription(jd?.job_description || initialItem.content || "");

      const primaryTarget = initialItem.targets?.[0];
      setAudienceType(primaryTarget?.target_type || "all");
      setTargetId(primaryTarget?.target_id || "");

      setCommentsEnabled(initialItem.comments_enabled ?? true);
      setReactionsEnabled(initialItem.reactions_enabled ?? true);
    } else {
      resetForm();
    }
    setValidationErrors({});
    setActiveTab("form");
  }, [initialItem, isOpen]);

  const resetForm = () => {
    setJobTitle("");
    setOrganizationName("");
    setOpportunityType("job");
    setJobSector("government");
    setJobType("teaching");
    setLocation("All India");
    setTotalVacancies("");

    setQualificationSummary("");
    setAgeLimit("");
    setSalaryPayScale("");

    setApplicationMode("online");
    setApplicationStartDate("");
    setApplicationDeadline("");
    setOfficialApplicationUrl("");
    setOfficialNotificationUrl("");
    setSourceReferenceUrl("");

    setJobDescription("");

    setAudienceType("all");
    setTargetId("");
    setCommentsEnabled(true);
    setReactionsEnabled(true);
  };

  const validateUrl = (url: string): boolean => {
    if (!url.trim()) return true;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const validate = (isSubmittingForReview: boolean): boolean => {
    const errs: Record<string, string> = {};

    if (isSubmittingForReview) {
      if (!jobTitle.trim()) errs.jobTitle = "Job title is required.";
      if (!organizationName.trim()) errs.organizationName = "Organization name is required.";
      if (!location.trim()) errs.location = "Job location is required.";
      if (!qualificationSummary.trim()) errs.qualificationSummary = "Qualification is required.";
      if (!jobDescription.trim()) errs.jobDescription = "Job description is required.";
      if (!sourceReferenceUrl.trim()) {
        errs.sourceReferenceUrl = "Source/reference URL is mandatory for verification.";
      }
      if (!applicationDeadline) {
        errs.applicationDeadline = "Application deadline is required.";
      } else {
        const d = new Date(applicationDeadline);
        if (isNaN(d.getTime())) {
          errs.applicationDeadline = "Invalid deadline date.";
        } else if (d <= new Date()) {
          errs.applicationDeadline = "Deadline must be in the future.";
        }
      }
    }

    // URL validations
    if (sourceReferenceUrl.trim() && !validateUrl(sourceReferenceUrl)) {
      errs.sourceReferenceUrl = "Must be a secure HTTPS link (e.g. https://...).";
    }
    if (officialApplicationUrl.trim() && !validateUrl(officialApplicationUrl)) {
      errs.officialApplicationUrl = "Must be a secure HTTPS link.";
    }
    if (officialNotificationUrl.trim() && !validateUrl(officialNotificationUrl)) {
      errs.officialNotificationUrl = "Must be a secure HTTPS link.";
    }

    // Date range validation
    if (applicationStartDate && applicationDeadline) {
      const s = new Date(applicationStartDate);
      const d = new Date(applicationDeadline);
      if (!isNaN(s.getTime()) && !isNaN(d.getTime()) && d < s) {
        errs.applicationDeadline = "Deadline cannot precede start date.";
      }
    }

    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (publishMode: "now" | "schedule", asDraft: boolean) => {
    const isReview = !asDraft;
    if (!validate(isReview)) {
      toast.error("Please resolve validation errors before submitting.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateJobUpdateInput = {
        title: jobTitle.trim(),
        content: jobDescription.trim(),
        priority: "normal",
        audience_type: audienceType,
        target_id: (audienceType === "class" || audienceType === "exam") ? targetId : null,
        publish_mode: asDraft ? "schedule" : publishMode,
        comments_enabled: commentsEnabled,
        reactions_enabled: reactionsEnabled,

        job_title: jobTitle.trim(),
        organization_name: organizationName.trim(),
        opportunity_type: opportunityType,
        job_sector: jobSector,
        job_type: jobType ? (jobType as JobFunctionalType) : null,
        location: location.trim(),
        total_vacancies: totalVacancies.trim() ? parseInt(totalVacancies.trim(), 10) : null,
        qualification_summary: qualificationSummary.trim(),
        age_limit: ageLimit.trim() || null,
        salary_pay_scale: salaryPayScale.trim() || null,
        application_start_date: applicationStartDate ? new Date(applicationStartDate).toISOString() : null,
        application_deadline: applicationDeadline
          ? new Date(applicationDeadline).toISOString()
          : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        application_mode: applicationMode,
        official_notification_url: officialNotificationUrl.trim() || null,
        official_application_url: officialApplicationUrl.trim() || null,
        source_reference_url: sourceReferenceUrl.trim(),
        job_description: jobDescription.trim(),
      };

      if (initialItem) {
        await updateExpertJobUpdate(initialItem.id, payload);
        toast.success(asDraft ? "Job update draft saved." : "Job update submitted for Admin review!");
      } else {
        await createExpertJobUpdate(payload);
        toast.success(
          asDraft
            ? "Job update saved as draft."
            : "Job update submitted to institutional admin for verification & review."
        );
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to save job update.");
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="expert-job-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 id="expert-job-modal-title" className="text-base font-black text-slate-900 dark:text-slate-100">
                {initialItem ? "Edit Job / Opportunity" : "Post Job / Career Opportunity"}
              </h2>
              <p className="text-[11px] text-slate-400">
                Structured recruitment announcement with official verification pipeline
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Form vs Preview Toggle */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setActiveTab("form")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  activeTab === "form"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Edit Form
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("preview")}
                className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                  activeTab === "preview"
                    ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close job update modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {activeTab === "preview" ? (
            /* PREVIEW MODE */
            <div className="space-y-4">
              <div className="p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xs text-indigo-700 dark:text-indigo-300 flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0" />
                <span>
                  This preview illustrates how candidates will view this job opportunity once approved by Admin.
                </span>
              </div>

              {/* Mock Job Card */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-[10px] font-black rounded-md uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                        {jobSector.toUpperCase()}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-md uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        {opportunityType.replace("_", " ").toUpperCase()}
                      </span>
                      {jobType && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {jobType === "teaching" ? "Teaching" : "Non-Teaching"}
                        </span>
                      )}
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-500/10 text-amber-600 border border-amber-500/20 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Source Verification Pending</span>
                      </span>
                    </div>

                    <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                      {jobTitle || "Job Opportunity Title"}
                    </h3>
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{organizationName || "Organization / Department Name"}</span>
                    </p>
                  </div>
                </div>

                {/* Key Attributes Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Location</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {location || "All India"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Vacancies</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Users className="w-3 h-3 text-slate-400" />
                      {totalVacancies || "Not Disclosed"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Deadline</span>
                    <span className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {applicationDeadline ? new Date(applicationDeadline).toLocaleDateString() : "Open"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block">Mode</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 uppercase">
                      {applicationMode}
                    </span>
                  </div>
                </div>

                {/* Eligibility & Pay */}
                <div className="text-xs space-y-1">
                  <p className="text-slate-700 dark:text-slate-300">
                    <span className="font-bold">Eligibility:</span> {qualificationSummary || "Qualification details"}
                  </p>
                  {ageLimit && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-semibold">Age Limit:</span> {ageLimit}
                    </p>
                  )}
                  {salaryPayScale && (
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-semibold">Pay Scale / Stipend:</span> {salaryPayScale}
                    </p>
                  )}
                </div>

                {/* Description */}
                <div className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                  {jobDescription || "Job overview and important instructions."}
                </div>

                {/* External links */}
                <div className="flex items-center gap-3 pt-2">
                  {officialApplicationUrl && (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Apply Online</span>
                    </span>
                  )}
                  {officialNotificationUrl && (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Official Notification PDF</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* FORM MODE */
            <div className="space-y-6">
              {/* SECTION 1: OPPORTUNITY INFO */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    1
                  </span>
                  <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Section 1 — Opportunity Identity & Classification
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Job / Opportunity Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      placeholder="e.g. Assistant Professor in Mathematics / WBPSC Assistant Engineer"
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.jobTitle ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    {validationErrors.jobTitle && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">{validationErrors.jobTitle}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Organization / Commission / Company <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="e.g. West Bengal Public Service Commission (WBPSC)"
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.organizationName ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    {validationErrors.organizationName && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">{validationErrors.organizationName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Opportunity Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={opportunityType}
                      onChange={(e) => setOpportunityType(e.target.value as OpportunityType)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="job">Regular Job / Full-Time</option>
                      <option value="internship">Internship Opportunity</option>
                      <option value="apprenticeship">Apprenticeship Program</option>
                      <option value="career_guidance">Career Guidance & Drive</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Job Sector <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setJobSector("government")}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          jobSector === "government"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        Government / PSU
                      </button>
                      <button
                        type="button"
                        onClick={() => setJobSector("private")}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          jobSector === "private"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        Private Sector
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Functional Job Category
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setJobType("teaching")}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          jobType === "teaching"
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        Teaching / Faculty
                      </button>
                      <button
                        type="button"
                        onClick={() => setJobType("non_teaching")}
                        className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          jobType === "non_teaching"
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                        }`}
                      >
                        Non-Teaching / Other
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Location / Region <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Kolkata, WB / All India / Remote"
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.location ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    {validationErrors.location && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">{validationErrors.location}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Total Vacancies (Optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={totalVacancies}
                      onChange={(e) => setTotalVacancies(e.target.value)}
                      placeholder="e.g. 150"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 2: ELIGIBILITY & COMPENSATION */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    2
                  </span>
                  <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Section 2 — Eligibility & Compensation
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Qualification Summary <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={qualificationSummary}
                      onChange={(e) => setQualificationSummary(e.target.value)}
                      placeholder="e.g. B.Ed / Master's Degree with NET/SET or B.Tech with 60% marks"
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.qualificationSummary ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    {validationErrors.qualificationSummary && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">
                        {validationErrors.qualificationSummary}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Age Limit (Optional)
                    </label>
                    <input
                      type="text"
                      value={ageLimit}
                      onChange={(e) => setAgeLimit(e.target.value)}
                      placeholder="e.g. 18 to 36 years (relaxation applies)"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Salary / Pay Scale / Stipend (Optional)
                    </label>
                    <input
                      type="text"
                      value={salaryPayScale}
                      onChange={(e) => setSalaryPayScale(e.target.value)}
                      placeholder="e.g. Level-10 (Rs. 56,100 - Rs. 1,77,500) or Rs. 25,000 / month"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: APPLICATION & DEADLINES */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    3
                  </span>
                  <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Section 3 — Application Mode & Important Dates
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Application Mode <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={applicationMode}
                      onChange={(e) => setApplicationMode(e.target.value as ApplicationMode)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="online">Online Portal</option>
                      <option value="offline">Offline / Postal</option>
                      <option value="walk_in">Walk-in Interview</option>
                      <option value="email">Email Application</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Start Date (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={applicationStartDate}
                      onChange={(e) => setApplicationStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Application Deadline <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="datetime-local"
                      value={applicationDeadline}
                      onChange={(e) => setApplicationDeadline(e.target.value)}
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.applicationDeadline ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    {validationErrors.applicationDeadline && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">
                        {validationErrors.applicationDeadline}
                      </p>
                    )}
                  </div>
                </div>

                {/* External URLs */}
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Official Source / Reference URL <span className="text-rose-500">* (HTTPS Required)</span>
                    </label>
                    <input
                      type="url"
                      value={sourceReferenceUrl}
                      onChange={(e) => setSourceReferenceUrl(e.target.value)}
                      placeholder="https://wbpsc.gov.in/notifications/2026/notice.pdf"
                      className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                        validationErrors.sourceReferenceUrl ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                      } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Required for institutional Admin verification before candidate publication.
                    </span>
                    {validationErrors.sourceReferenceUrl && (
                      <p className="text-[10px] text-rose-500 font-semibold mt-1">
                        {validationErrors.sourceReferenceUrl}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Official Application Portal URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={officialApplicationUrl}
                        onChange={(e) => setOfficialApplicationUrl(e.target.value)}
                        placeholder="https://apply.organization.gov.in"
                        className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                          validationErrors.officialApplicationUrl ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                        } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                      />
                      {validationErrors.officialApplicationUrl && (
                        <p className="text-[10px] text-rose-500 font-semibold mt-1">
                          {validationErrors.officialApplicationUrl}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                          Official Notification PDF (Optional)
                        </label>
                        <label className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 cursor-pointer flex items-center gap-1">
                          {isUploadingPdf ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <UploadCloud className="w-3 h-3" />
                          )}
                          <span>{isUploadingPdf ? "Uploading to R2..." : "Upload PDF to R2"}</span>
                          <input
                            type="file"
                            accept=".pdf,application/pdf"
                            className="hidden"
                            disabled={isUploadingPdf}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
                                toast.error("Please upload a valid PDF document.");
                                return;
                              }
                              setIsUploadingPdf(true);
                              try {
                                const res = await AnnouncementStorageService.uploadFileToR2(file, "job-notifications");
                                setOfficialNotificationUrl(`https://storage.prefix4mock.com/${res.file_path}`);
                                toast.success("Notification PDF uploaded to Cloudflare R2!");
                              } catch (err: any) {
                                toast.error(err.message || "Failed to upload to R2.");
                              } finally {
                                setIsUploadingPdf(false);
                              }
                            }}
                          />
                        </label>
                      </div>
                      <input
                        type="url"
                        value={officialNotificationUrl}
                        onChange={(e) => setOfficialNotificationUrl(e.target.value)}
                        placeholder="https://organization.gov.in/advt_01_2026.pdf"
                        className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                          validationErrors.officialNotificationUrl ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                        } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                      />
                      {validationErrors.officialNotificationUrl && (
                        <p className="text-[10px] text-rose-500 font-semibold mt-1">
                          {validationErrors.officialNotificationUrl}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: DESCRIPTION & TARGETING */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 pb-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    4
                  </span>
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Section 4 — Detailed Job Description & Instructions
                  </h3>
                </div>

                <div>
                  <textarea
                    rows={5}
                    value={jobDescription}
                    onChange={(e) => setJobDescription(e.target.value)}
                    placeholder="Provide selection procedure details, exam stages, syllabus references, documents required, and preparation advice..."
                    className={`w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border ${
                      validationErrors.jobDescription ? "border-rose-500" : "border-slate-200 dark:border-slate-700"
                    } rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20`}
                  />
                  {validationErrors.jobDescription && (
                    <p className="text-[10px] text-rose-500 font-semibold mt-1">
                      {validationErrors.jobDescription}
                    </p>
                  )}
                </div>

                {/* Audience Targeting */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Target Candidate Audience
                    </label>
                    <select
                      value={audienceType}
                      onChange={(e) => {
                        setAudienceType(e.target.value as AudienceType);
                        setTargetId("");
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      <option value="all">Everyone (All Students & Aspirants)</option>
                      <option value="student">Students Only</option>
                      <option value="aspirant">Competitive Exam Aspirants Only</option>
                      <option value="class">Specific Class</option>
                      <option value="exam">Specific Target Exam</option>
                    </select>
                  </div>

                  {audienceType === "class" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Select Class
                      </label>
                      <select
                        value={targetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      >
                        <option value="">-- Choose Class --</option>
                        {taxonomy.classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {audienceType === "exam" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Select Exam
                      </label>
                      <select
                        value={targetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      >
                        <option value="">-- Choose Exam --</option>
                        {taxonomy.exams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.name} ({ex.code})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Discussions & Reactions */}
                <div className="flex items-center gap-6 pt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={commentsEnabled}
                      onChange={(e) => setCommentsEnabled(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                    />
                    <span>Allow Candidate Comments & Queries</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={reactionsEnabled}
                      onChange={(e) => setReactionsEnabled(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                    />
                    <span>Enable Reactions</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <button
            type="button"
            onClick={() => handleSubmit("schedule", true)}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>Save as Draft</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmit("now", false)}
              disabled={isSubmitting}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-600/20 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{initialItem ? "Update & Submit for Review" : "Submit for Admin Review"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
