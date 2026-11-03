"use client";

import React, { useState, useEffect } from "react";
import {
  Edit2,
  X,
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  GraduationCap,
  Briefcase,
  MapPin,
  Shield,
  Loader2,
  RotateCw,
  Copy,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getUserById, type AdminUserDetails } from "@/lib/actions/users";
import toast from "react-hot-toast";

interface UserViewModalProps {
  role: "student" | "aspirant" | "expert";
  user?: { id: string; email?: string; [key: string]: any } | null;
  onEdit: () => void;
  onClose: () => void;
}

type TabKey = "overview" | "personal" | "academic" | "address" | "account";

export default function UserViewModal({ role, user, onEdit, onClose }: UserViewModalProps) {
  const [details, setDetails] = useState<AdminUserDetails | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [copiedId, setCopiedId] = useState(false);

  // Fetch complete user data whenever user ID changes
  const fetchUserDetails = async (userId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getUserById(userId);
      if (res.success && res.user) {
        setDetails(res.user);
      } else {
        setError(res.error || "Failed to retrieve user profile.");
      }
    } catch (err: any) {
      setError(err.message || "Network error loading user details.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      // Clear previous details immediately to prevent showing stale data
      setDetails(null);
      setActiveTab("overview");
      fetchUserDetails(user.id);
    }
  }, [user?.id]);

  const handleCopyId = () => {
    if (!details?.id) return;
    navigator.clipboard.writeText(details.id);
    setCopiedId(true);
    toast.success("User ID copied to clipboard");
    setTimeout(() => setCopiedId(false), 2000);
  };

  if (!user) return null;

  const renderField = (label: string, value: any, options?: { isBadge?: boolean; badgeColor?: string }) => {
    const isMissing = value === null || value === undefined || value === "" || value === false;
    return (
      <div className="flex flex-col sm:flex-row sm:items-center justify-between py-2 border-b border-border/40 dark:border-slate-800/40 text-xs gap-1">
        <span className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[11px]">
          {label}
        </span>
        {isMissing ? (
          <span className="italic text-slate-400 dark:text-slate-500 font-normal">Not provided</span>
        ) : options?.isBadge ? (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
              options.badgeColor || "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
            }`}
          >
            {String(value)}
          </span>
        ) : (
          <span className="font-medium text-slate-800 dark:text-slate-200 select-all sm:text-right max-w-full sm:max-w-[340px] break-words">
            {String(value)}
          </span>
        )}
      </div>
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "active":
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">Active</span>;
      case "suspended":
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">Suspended</span>;
      case "blocked":
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">Blocked</span>;
      case "pending":
      case "pending_approval":
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">Pending</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20">{status}</span>;
    }
  };

  const getAvatarInitials = () => {
    const first = details?.profile?.first_name || user.profile?.first_name || "";
    const last = details?.profile?.last_name || user.profile?.last_name || "";
    if (first || last) {
      return (first.charAt(0) + last.charAt(0)).toUpperCase();
    }
    const email = details?.email || user.email || "U";
    return email.charAt(0).toUpperCase();
  };

  const academicTabLabel = role === "expert" ? "Professional" : "Academic";

  return (
    <div className="flex flex-col h-full max-h-[80vh] overflow-hidden">
      {/* 1. Header Hero Box */}
      <div className="p-4 bg-slate-50/70 dark:bg-slate-900/40 border border-border/80 dark:border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center sm:items-start gap-4 shrink-0">
        {/* Avatar */}
        {details?.profile?.avatar_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={details.profile.avatar_url}
            alt={details.profile.display_name}
            className="w-16 h-16 rounded-full object-cover border-2 border-indigo-500/20 shadow-sm shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500/15 via-purple-500/15 to-indigo-600/20 border-2 border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-xl shadow-inner shrink-0">
            {getAvatarInitials()}
          </div>
        )}

        {/* Identity & Status */}
        <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {details?.profile?.display_name || user.profile?.display_name || user.email}
            </h3>
            {getStatusBadge(details?.account_status || user.account_status || "active")}
            <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              {details?.primary_role || role}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1 truncate">
              <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              {details?.email || user.email}
            </span>
            {(details?.phone || user.phone) && (
              <span className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                {details?.phone || user.phone}
              </span>
            )}
          </div>

          <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
            <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
              ID: {details?.id || user.id}
            </span>
            <button
              onClick={handleCopyId}
              className="p-1 text-slate-400 hover:text-indigo-500 rounded transition-colors cursor-pointer"
              title="Copy User ID"
            >
              {copiedId ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-border dark:border-slate-800/80 mt-3 pt-1 px-1 overflow-x-auto no-scrollbar shrink-0">
        {(
          [
            { key: "overview", label: "Overview" },
            { key: "personal", label: "Personal" },
            { key: "academic", label: academicTabLabel },
            { key: "address", label: "Address & Location" },
            { key: "account", label: "Account & Audit" },
          ] as { key: TabKey; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-3 py-2 text-xs font-semibold rounded-t-lg transition-all border-b-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.key
                ? "border-indigo-600 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/20"
                : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3. Tab Body Area */}
      <div className="flex-1 overflow-y-auto no-scrollbar py-3 px-1">
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
            <span className="text-xs font-medium">Loading complete profile...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs flex flex-col items-center gap-2">
            <span>{error}</span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => fetchUserDetails(user.id)}
              className="flex items-center gap-1 font-semibold"
            >
              <RotateCw className="w-3 h-3" /> Retry
            </Button>
          </div>
        ) : details ? (
          <div className="space-y-4">
            {/* TAB: OVERVIEW */}
            {activeTab === "overview" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-slate-900/30 border border-border/60 dark:border-slate-800/60 space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Account Status</span>
                    <div className="flex items-center gap-2 pt-0.5">
                      {getStatusBadge(details.account_status)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50/60 dark:bg-slate-900/30 border border-border/60 dark:border-slate-800/60 space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Primary Role</span>
                    <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase pt-0.5">
                      {details.primary_role}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border/60 dark:border-slate-800/60 p-3 space-y-1 bg-white dark:bg-slate-950">
                  <h4 className="text-[11px] font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-2">Quick Highlights</h4>
                  {renderField("Full Name", `${details.profile.first_name} ${details.profile.last_name}`.trim() || null)}
                  {renderField("Email Address", details.email)}
                  {renderField("Phone Number", details.phone)}
                  {renderField("Email Verified", details.email_verified ? "Verified" : "Unverified")}
                  {renderField("Phone Verified", details.phone_verified ? "Verified" : "Unverified")}
                  {renderField("Registration Method", details.registration_method)}
                  {renderField("Member Since", new Date(details.created_at).toLocaleDateString())}
                  {renderField("Last Login", details.last_login_at ? new Date(details.last_login_at).toLocaleString() : null)}
                </div>
              </div>
            )}

            {/* TAB: PERSONAL INFORMATION */}
            {activeTab === "personal" && (
              <div className="rounded-xl border border-border/60 dark:border-slate-800/60 p-3 space-y-1 bg-white dark:bg-slate-950">
                {renderField("First Name", details.profile.first_name)}
                {renderField("Last Name", details.profile.last_name)}
                {renderField("Display Name", details.profile.display_name)}
                {renderField("Gender", details.profile.gender)}
                {renderField("Date of Birth", details.profile.date_of_birth)}
                {renderField("Bio / Summary", details.profile.bio)}
              </div>
            )}

            {/* TAB: ACADEMIC / PROFESSIONAL */}
            {activeTab === "academic" && (
              <div className="rounded-xl border border-border/60 dark:border-slate-800/60 p-3 space-y-1 bg-white dark:bg-slate-950">
                {/* Student Profile Info */}
                {details.student_profile && (
                  <>
                    {renderField("School / Institution", details.student_profile.school_name)}
                    {renderField("School UDISE Code", details.student_profile.udise_code)}
                    {renderField("School District", details.student_profile.school_district)}
                    {renderField("School Block", details.student_profile.school_block)}
                    {renderField("Education Board", details.student_profile.board_name)}
                    {renderField("Academic Class", details.student_profile.class_name)}
                    {renderField("Academic Stream", details.student_profile.stream)}
                    {renderField("Roll Number", details.student_profile.roll_number)}
                    {renderField("Target Academic Year", details.student_profile.target_academic_year)}
                  </>
                )}

                {/* Aspirant Profile Info */}
                {details.aspirant_profile && (
                  <>
                    {renderField("Target Examination", details.aspirant_profile.target_exam_name)}
                    {renderField("Exam Code", details.aspirant_profile.target_exam_code)}
                    {renderField("Target Exam Year", details.aspirant_profile.target_year)}
                    {renderField("Preparation Level", details.aspirant_profile.preparation_level)}
                    {renderField("Preparation Mode", details.aspirant_profile.preparation_mode)}
                  </>
                )}

                {/* Expert Profile Info */}
                {details.expert_profile && (
                  <>
                    {renderField("Designation", details.expert_profile.designation)}
                    {renderField("Academic Qualification", details.expert_profile.qualification)}
                    {renderField("Specialization Area", details.expert_profile.specialization)}
                    {renderField(
                      "Teaching Languages",
                      details.expert_profile.teaching_languages.length > 0
                        ? details.expert_profile.teaching_languages.join(", ")
                        : null
                    )}
                    {renderField(
                      "Teaching Experience",
                      details.expert_profile.experience_years !== null
                        ? `${details.expert_profile.experience_years} Years`
                        : null
                    )}
                    {renderField("Verification Status", details.expert_profile.verification_status)}
                    {details.expert_profile.verification_document_url && (
                      <div className="flex items-center justify-between py-2 border-b border-border/40 dark:border-slate-800/40 text-xs">
                        <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11px]">
                          Verification Document
                        </span>
                        <a
                          href={details.expert_profile.verification_document_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-600 dark:text-indigo-400 underline font-medium"
                        >
                          View Document
                        </a>
                      </div>
                    )}
                  </>
                )}

                {!details.student_profile && !details.aspirant_profile && !details.expert_profile && (
                  <div className="py-6 text-center text-xs text-slate-400 italic">
                    No role-specific profile records found for this user.
                  </div>
                )}
              </div>
            )}

            {/* TAB: ADDRESS & LOCATION */}
            {activeTab === "address" && (
              <div className="rounded-xl border border-border/60 dark:border-slate-800/60 p-3 space-y-1 bg-white dark:bg-slate-950">
                {renderField("Street / Address Line", details.profile.address_line)}
                {renderField("City / Locality", details.profile.city)}
                {renderField("Block", details.profile.block)}
                {renderField("District", details.profile.district)}
                {renderField("State", details.profile.state)}
                {renderField("Postal Code / PIN", details.profile.postal_code)}
                {renderField("Country", details.profile.country)}
              </div>
            )}

            {/* TAB: ACCOUNT & SECURITY */}
            {activeTab === "account" && (
              <div className="rounded-xl border border-border/60 dark:border-slate-800/60 p-3 space-y-1 bg-white dark:bg-slate-950">
                {renderField("Account ID (UUID)", details.id)}
                {renderField("Account Status", details.account_status)}
                {renderField("Assigned Role(s)", details.roles.map((r) => r.name || r.code).join(", "))}
                {renderField("Primary Role", details.primary_role)}
                {renderField("Registration Method", details.registration_method)}
                {renderField("Onboarding Status", details.onboarding_completed ? "Completed" : "Incomplete")}
                {renderField("Onboarding Step", details.onboarding_step)}
                {renderField("Email Verified At", details.email_verified_at ? new Date(details.email_verified_at).toLocaleString() : null)}
                {renderField("Phone Verified At", details.phone_verified_at ? new Date(details.phone_verified_at).toLocaleString() : null)}
                {renderField("Created At", new Date(details.created_at).toLocaleString())}
                {renderField("Last Updated", new Date(details.updated_at).toLocaleString())}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* 4. Footer Actions */}
      <div className="pt-3 border-t border-border dark:border-slate-800/80 mt-auto flex items-center justify-end gap-2.5 shrink-0">
        <Button
          variant="outline"
          size="sm"
          onClick={onClose}
          className="cursor-pointer font-semibold select-none text-xs"
        >
          Close
        </Button>
        <Button
          size="sm"
          onClick={onEdit}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer px-4 text-xs"
        >
          <Edit2 className="w-3.5 h-3.5" />
          Edit User
        </Button>
      </div>
    </div>
  );
}
