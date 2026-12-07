"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  Search,
  UserCheck,
  UserPlus,
  Percent,
  Mail,
  Phone,
  FileText,
  AlertCircle,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  User,
  Ban,
  Clock,
  Sparkles,
  ArrowLeft,
} from "lucide-react";
import toast from "react-hot-toast";

export type PartnerCreationMode = "link_expert" | "create_user";

export interface EligibleExpertCandidate {
  id: string;
  email: string;
  phone?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  primary_role?: string;
  roles?: string[];
  account_status?: string;
  onboarding_completed?: boolean;
  expert_profile_exists?: boolean;
  verification_status?: string | null;
  existing_partner_id?: string | null;
  existing_partner_code?: string | null;
  existing_partner_status?: string | null;
  eligible: boolean;
  ineligibility_reason?: string | null;
}

export interface CreatedPartnerResult {
  id: string;
  partner_code: string;
  display_name: string;
  contact_email: string;
  contact_phone: string | null;
  share_percentage: number | string;
  status: string;
  mode?: PartnerCreationMode;
}

interface DesignatePartnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function suggestPartnerCode(seedText: string): string {
  const cleaned = seedText
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
  const base = cleaned.length >= 2 ? cleaned : "PARTNER";
  const suffix = Math.floor(100 + Math.random() * 900);
  return `PTR_${base}_${suffix}`;
}

function getCandidateDisplayName(cand: EligibleExpertCandidate): string {
  if (cand.first_name || cand.last_name) {
    return `${cand.first_name || ""} ${cand.last_name || ""}`.trim();
  }
  if (cand.display_name && cand.display_name.trim()) {
    return cand.display_name.trim();
  }
  return cand.email;
}

function CandidateStatusBadges({ cand }: { cand: EligibleExpertCandidate }) {
  const verif = (cand.verification_status || "").toLowerCase();
  const partnerStatus = (cand.existing_partner_status || "").toLowerCase();

  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
      {!cand.expert_profile_exists ? (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20">
          <Clock className="w-2.5 h-2.5" />
          No Expert Profile
        </span>
      ) : verif === "verified" ? (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
          <ShieldCheck className="w-2.5 h-2.5" />
          Expert Verified
        </span>
      ) : verif === "rejected" ? (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
          <Ban className="w-2.5 h-2.5" />
          Rejected
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
          <Clock className="w-2.5 h-2.5" />
          {cand.verification_status ? `Verif: ${cand.verification_status}` : "Pending Verif"}
        </span>
      )}

      {partnerStatus && (
        <span
          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
            partnerStatus === "terminated"
              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
              : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20"
          }`}
        >
          <ShieldAlert className="w-2.5 h-2.5" />
          {cand.existing_partner_code
            ? `Partner (${partnerStatus}): ${cand.existing_partner_code}`
            : `Partner (${partnerStatus})`}
        </span>
      )}
    </div>
  );
}

export default function DesignatePartnerModal({
  isOpen,
  onClose,
  onSuccess,
}: DesignatePartnerModalProps) {
  // Active workflow mode
  const [mode, setMode] = useState<PartnerCreationMode>("link_expert");

  // Mode B Candidate Search State
  const [userSearch, setUserSearch] = useState("");
  const [eligibleOnlyFilter, setEligibleOnlyFilter] = useState(false);
  const [candidateList, setCandidateList] = useState<EligibleExpertCandidate[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<EligibleExpertCandidate | null>(null);

  // Shared & Mode A Identity Fields State
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [partnerCode, setPartnerCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [sharePercentage, setSharePercentage] = useState("10.00");
  const [adminNotes, setAdminNotes] = useState("");

  // Confirmation & Result States
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorStatusCode, setErrorStatusCode] = useState<number | null>(null);
  const [createdResult, setCreatedResult] = useState<CreatedPartnerResult | null>(null);

  const fetchCandidates = useCallback(async () => {
    if (!isOpen || mode !== "link_expert") return;
    setSearchingUsers(true);
    setSearchError(null);
    try {
      const queryParams = new URLSearchParams({
        limit: "25",
        role: "expert",
        ...(eligibleOnlyFilter ? { eligibleOnly: "true" } : {}),
        ...(userSearch.trim() ? { search: userSearch.trim() } : {}),
      });
      const res = await fetch(`/api/admin/partners/eligible-users?${queryParams.toString()}`, {
        credentials: "include",
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !Array.isArray(json.data)) {
        throw new Error(json?.error || json?.message || "Failed to load Expert candidates.");
      }
      setCandidateList(json.data);
    } catch (err: unknown) {
      setCandidateList([]);
      setSearchError(err instanceof Error ? err.message : "Failed to load Expert candidates.");
    } finally {
      setSearchingUsers(false);
    }
  }, [isOpen, mode, userSearch, eligibleOnlyFilter]);

  useEffect(() => {
    if (!isOpen || mode !== "link_expert") return;
    const timer = setTimeout(() => {
      fetchCandidates();
    }, 250);
    return () => clearTimeout(timer);
  }, [isOpen, mode, fetchCandidates]);

  const handleSelectUser = (user: EligibleExpertCandidate) => {
    if (!user.eligible) {
      setFormError(user.ineligibility_reason || "Selected user is not eligible for Partner designation.");
      return;
    }
    setSelectedUser(user);
    setContactEmail(user.email);
    setContactPhone(user.phone || "");
    const baseName = getCandidateDisplayName(user);
    const seed = user.first_name || user.email.split("@")[0] || "PARTNER";
    setPartnerCode(suggestPartnerCode(seed));
    setDisplayName(
      user.first_name
        ? `${baseName} Partner Program`
        : `${user.email.split("@")[0]} Partner`
    );
    setFormError(null);
    setErrorStatusCode(null);
    setConfirming(false);
  };

  const resetFormFields = () => {
    setSelectedUser(null);
    setUserSearch("");
    setFirstName("");
    setLastName("");
    setPartnerCode("");
    setDisplayName("");
    setContactEmail("");
    setContactPhone("");
    setSharePercentage("10.00");
    setAdminNotes("");
    setConfirming(false);
    setFormError(null);
    setErrorStatusCode(null);
  };

  const handleResetAll = () => {
    resetFormFields();
    setCreatedResult(null);
    setMode("link_expert");
  };

  const handleSwitchMode = (nextMode: PartnerCreationMode) => {
    setMode(nextMode);
    resetFormFields();
    setCreatedResult(null);
  };

  const handleClose = () => {
    handleResetAll();
    onClose();
  };

  const validateBeforeConfirm = (): number | null => {
    setFormError(null);
    setErrorStatusCode(null);

    if (mode === "link_expert") {
      if (!selectedUser) {
        setFormError("Please search and select an eligible verified Expert first.");
        return null;
      }
      if (!selectedUser.eligible) {
        setFormError(selectedUser.ineligibility_reason || "Selected Expert is not eligible.");
        return null;
      }
    }

    const cleanedCode = partnerCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,50}$/.test(cleanedCode)) {
      setFormError("Partner Code must be 3-50 characters using letters, numbers, hyphens, or underscores.");
      return null;
    }

    if (!displayName.trim() || displayName.trim().length > 150) {
      setFormError("Display Name is required (1-150 characters).");
      return null;
    }

    const emailNormalized = contactEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
      setFormError("A valid Contact Email address is required.");
      return null;
    }

    if (contactPhone.trim()) {
      const digits = contactPhone.trim().replace(/\D/g, "");
      if (contactPhone.trim().length > 20 || digits.length < 7 || digits.length > 15) {
        setFormError("Contact phone must be a valid phone number (7-15 digits, max 20 characters).");
        return null;
      }
    }

    const shareNum = Number(sharePercentage);
    if (!Number.isFinite(shareNum) || shareNum < 0 || shareNum > 100) {
      setFormError("Share percentage must be between 0.00% and 100.00%.");
      return null;
    }
    if (Math.abs(shareNum - Math.round(shareNum * 100) / 100) > 0.00001) {
      setFormError("Share percentage cannot have more than 2 decimal places.");
      return null;
    }

    return Number(shareNum.toFixed(2));
  };

  const handleReviewStep = (e: React.FormEvent) => {
    e.preventDefault();
    const validShare = validateBeforeConfirm();
    if (validShare === null) return;
    setConfirming(true);
  };

  const handleFinalSubmit = async () => {
    const validShare = validateBeforeConfirm();
    if (validShare === null) {
      setConfirming(false);
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        mode === "create_user"
          ? {
              mode: "create_user",
              firstName: firstName.trim() || undefined,
              lastName: lastName.trim() || undefined,
              partnerCode: partnerCode.trim().toUpperCase(),
              displayName: displayName.trim(),
              contactEmail: contactEmail.trim().toLowerCase(),
              contactPhone: contactPhone.trim() || undefined,
              sharePercentage: validShare,
              notes: adminNotes.trim() || undefined,
            }
          : {
              mode: "link_expert",
              userId: selectedUser!.id,
              partnerCode: partnerCode.trim().toUpperCase(),
              displayName: displayName.trim(),
              contactEmail: contactEmail.trim().toLowerCase(),
              contactPhone: contactPhone.trim() || undefined,
              sharePercentage: validShare,
              notes: adminNotes.trim() || undefined,
            };

      const res = await fetch("/api/admin/partners", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setErrorStatusCode(res.status);
        throw new Error(json?.error || json?.message || `Failed to complete partner creation (${res.status}).`);
      }

      const data = json.data as CreatedPartnerResult;
      setCreatedResult({ ...data, mode });
      setConfirming(false);
      toast.success(
        mode === "create_user"
          ? `New Partner "${data.partner_code}" created (${data.status}).`
          : `Expert designated as Partner "${data.partner_code}" (${data.status}).`
      );
      onSuccess();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred.";
      setFormError(message);
      setConfirming(false);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-creation-modal-title"
    >
      <div className="relative w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              {mode === "create_user" ? (
                <UserPlus className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="partner-creation-modal-title" className="text-base font-bold text-foreground">
                Partner Onboarding &amp; Designation
              </h2>
              <p className="text-xs text-muted-foreground">
                Create a standalone Partner account (Mode A) or designate a verified Expert (Mode B).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Partner creation modal"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Result State */}
        {createdResult ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    {createdResult.mode === "create_user"
                      ? "Mode A Complete: New Partner Account & Profile Created"
                      : "Mode B Complete: Verified Expert Designated as Partner"}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    The Partner directory has been refreshed with the newly provisioned record.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-500/20 text-xs">
                <div className="p-3 rounded-xl bg-background/80 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Resulting Partner Code
                  </div>
                  <div className="font-mono text-sm font-black text-foreground mt-1">
                    {createdResult.partner_code}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-background/80 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Initial Partner Status
                  </div>
                  <div className="mt-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      <ShieldCheck className="w-3 h-3" />
                      {createdResult.status}
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-background/80 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Display Name
                  </div>
                  <div className="font-semibold text-foreground mt-1">
                    {createdResult.display_name}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-background/80 border border-border">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Configured Share Rate
                  </div>
                  <div className="font-bold text-purple-600 dark:text-purple-400 mt-1">
                    {Number(createdResult.share_percentage).toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => handleSwitchMode(mode)}
                className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl border border-border cursor-pointer"
              >
                Create / Designate Another
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl shadow-md cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted/60 border border-border">
              <button
                type="button"
                onClick={() => handleSwitchMode("link_expert")}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "link_expert"
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-purple-600" />
                <span>Mode B: Select Eligible Expert</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode("create_user")}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  mode === "create_user"
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 text-indigo-600" />
                <span>Mode A: Create New Partner</span>
              </button>
            </div>

            {/* Backend / Validation Error Banner */}
            {formError && (
              <div
                role="alert"
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                  errorStatusCode === 409
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
                    : "bg-destructive/10 border-destructive/20 text-destructive"
                }`}
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1.5">
                  <div className="font-semibold">
                    {errorStatusCode === 409 ? "Conflict Detected (409)" : "Validation / Authorization Error"}
                  </div>
                  <p>{formError}</p>
                  {mode === "create_user" && errorStatusCode === 409 && formError.toLowerCase().includes("mode b") && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevEmail = contactEmail;
                        handleSwitchMode("link_expert");
                        setUserSearch(prevEmail);
                      }}
                      className="text-[11px] font-bold underline cursor-pointer"
                    >
                      Switch to Mode B &amp; search for {contactEmail}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Final Confirmation Step */}
            {confirming ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/25 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-foreground uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 text-purple-600" />
                    <span>
                      Confirm {mode === "create_user" ? "New Partner User Creation" : "Expert Partner Designation"}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Review the details below before committing. Server-side validation and eligibility checks will execute inside an atomic transaction.
                  </p>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-border">
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Workflow Mode</dt>
                      <dd className="font-semibold text-foreground mt-0.5">
                        {mode === "create_user" ? "Mode A — New Partner User" : "Mode B — Existing Verified Expert"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Initial Partner Status</dt>
                      <dd className="font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        active (server-assigned)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Partner Code</dt>
                      <dd className="font-mono font-bold text-foreground mt-0.5">{partnerCode.trim().toUpperCase()}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Display Name</dt>
                      <dd className="font-semibold text-foreground mt-0.5">{displayName.trim()}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Email</dt>
                      <dd className="text-foreground mt-0.5">{contactEmail.trim().toLowerCase()}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase font-bold text-muted-foreground">Share Rate</dt>
                      <dd className="font-bold text-purple-600 dark:text-purple-400 mt-0.5">
                        {Number(sharePercentage).toFixed(2)}%
                      </dd>
                    </div>
                    {contactPhone.trim() && (
                      <div>
                        <dt className="text-[10px] uppercase font-bold text-muted-foreground">Phone</dt>
                        <dd className="text-foreground mt-0.5">{contactPhone.trim()}</dd>
                      </div>
                    )}
                    {mode === "link_expert" && selectedUser && (
                      <div>
                        <dt className="text-[10px] uppercase font-bold text-muted-foreground">Selected Expert</dt>
                        <dd className="text-foreground mt-0.5 font-mono text-[11px]">{selectedUser.id}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl border border-border cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalSubmit}
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 rounded-xl shadow-md cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{mode === "create_user" ? "Creating Partner..." : "Designating..."}</span>
                      </>
                    ) : (
                      <span>
                        {mode === "create_user" ? "Confirm & Create Partner" : "Confirm Designation"}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReviewStep} className="space-y-5">
                {/* Mode B Step 1: Eligible Expert Search */}
                {mode === "link_expert" ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                        Step 1: Search &amp; Select Verified Expert
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={eligibleOnlyFilter}
                          onChange={(e) => setEligibleOnlyFilter(e.target.checked)}
                          className="rounded border-border text-purple-600 focus:ring-purple-500"
                        />
                        <span>Eligible verified only</span>
                      </label>
                    </div>

                    {!selectedUser ? (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                          <input
                            type="text"
                            value={userSearch}
                            onChange={(e) => setUserSearch(e.target.value)}
                            placeholder="Search Expert accounts by email or name..."
                            className="w-full pl-9 pr-4 py-2.5 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                          />
                          {searchingUsers && (
                            <Loader2 className="w-4 h-4 absolute right-3 top-3 text-purple-500 animate-spin" />
                          )}
                        </div>

                        <div className="max-h-52 overflow-y-auto border border-border rounded-xl divide-y divide-border bg-muted/20">
                          {searchError ? (
                            <div className="p-4 text-center text-xs text-destructive space-y-2">
                              <div>{searchError}</div>
                              <button
                                type="button"
                                onClick={fetchCandidates}
                                className="px-3 py-1 rounded-lg bg-secondary border border-border text-foreground font-semibold cursor-pointer"
                              >
                                Retry Search
                              </button>
                            </div>
                          ) : candidateList.length === 0 ? (
                            <div className="p-4 text-center text-xs text-muted-foreground">
                              {searchingUsers
                                ? "Searching Expert accounts..."
                                : "No matching Expert users found."}
                            </div>
                          ) : (
                            candidateList.map((cand) => {
                              const isSelectable = Boolean(cand.eligible);
                              return (
                                <button
                                  key={cand.id}
                                  type="button"
                                  disabled={!isSelectable}
                                  onClick={() => handleSelectUser(cand)}
                                  className={`w-full text-left p-3 transition-colors flex flex-col gap-1.5 ${
                                    isSelectable
                                      ? "hover:bg-purple-500/5 cursor-pointer group"
                                      : "opacity-60 bg-muted/30 cursor-not-allowed"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center text-muted-foreground shrink-0">
                                        <User className="w-3.5 h-3.5" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold text-foreground truncate">
                                          {getCandidateDisplayName(cand)}
                                        </div>
                                        <div className="text-[11px] text-muted-foreground truncate">
                                          {cand.email}
                                        </div>
                                      </div>
                                    </div>
                                    <CandidateStatusBadges cand={cand} />
                                  </div>
                                  {!isSelectable && cand.ineligibility_reason && (
                                    <div className="text-[10px] text-muted-foreground pl-9">
                                      Unavailable: {cand.ineligibility_reason}
                                    </div>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <CheckCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-foreground truncate">
                              {getCandidateDisplayName(selectedUser)}
                            </div>
                            <div className="text-[11px] text-purple-700 dark:text-purple-300 truncate">
                              Verified Expert &bull; {selectedUser.email}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUser(null);
                            setFormError(null);
                          }}
                          className="text-xs text-purple-600 dark:text-purple-400 font-bold hover:underline shrink-0 cursor-pointer"
                        >
                          Change Expert
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Mode A Step 1: New User Identity Inputs */
                  <div className="space-y-3">
                    <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                      Step 1: New Partner Identity (Passwordless Account)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          First Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="e.g. Ananya"
                          maxLength={100}
                          className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          Last Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="e.g. Roy"
                          maxLength={100}
                          className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 2: Partner Configuration */}
                <div className="space-y-4 pt-2 border-t border-border">
                  <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
                    Step 2: Partner Configuration &amp; Financial Share
                  </label>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Partner Code <span className="text-destructive">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setPartnerCode(suggestPartnerCode(displayName || contactEmail.split("@")[0] || "PARTNER"))
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-600 dark:text-purple-400 hover:underline cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Generate</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={partnerCode}
                        onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                        placeholder="e.g. PTR_TECHEDU_10"
                        className="w-full px-3.5 py-2 text-xs font-mono uppercase rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        Display Name <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. EduTech Global"
                        maxLength={150}
                        className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        {mode === "create_user" ? "Account & Contact Email" : "Contact Email"}{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <div className="relative">
                        <Mail className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          readOnly={mode === "link_expert" && Boolean(selectedUser)}
                          placeholder="partner@domain.com"
                          className={`w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500 ${
                            mode === "link_expert" && selectedUser
                              ? "bg-muted/50 text-muted-foreground"
                              : "bg-background"
                          }`}
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        Contact Phone (Optional)
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                        <input
                          type="tel"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+91 9876543210"
                          maxLength={20}
                          className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        />
                      </div>
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        Revenue Share Percentage (%) <span className="text-destructive">*</span>
                      </label>
                      <div className="relative max-w-xs">
                        <Percent className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={sharePercentage}
                          onChange={(e) => setSharePercentage(e.target.value)}
                          className="w-full pl-9 pr-3.5 py-2 text-xs font-bold rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                          required
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Commission percentage configured for coupon-attributed transactions (0.00% - 100.00%).
                      </p>
                    </div>

                    <div className="md:col-span-2">
                      <label className="text-xs font-medium text-muted-foreground block mb-1">
                        Internal Administrative Notes (Optional)
                      </label>
                      <div className="relative">
                        <FileText className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                        <textarea
                          rows={2}
                          value={adminNotes}
                          onChange={(e) => setAdminNotes(e.target.value)}
                          maxLength={2000}
                          placeholder="Reference agreement, campaign target, or special terms..."
                          className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Architecture Safety Note */}
                  <div className="p-3.5 rounded-xl bg-secondary/60 border border-border flex items-start gap-3">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-[11px] text-muted-foreground leading-relaxed">
                      {mode === "create_user" ? (
                        <>
                          <strong className="text-foreground">Partner-Only Isolation (Mode A):</strong> Creates an active passwordless user with Partner Workspace access (`/partner`) only — zero Student, Expert, or Admin financial permissions are assigned.
                        </>
                      ) : (
                        <>
                          <strong className="text-foreground">Role Coexistence Protected (Mode B):</strong> Designating a verified Expert as a Partner preserves their Expert authoring access and default Expert Dashboard while enabling Partner Workspace access.
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
                  <button
                    type="button"
                    onClick={handleClose}
                    disabled={submitting}
                    className="px-4 py-2 text-xs font-bold text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-all border border-border cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || (mode === "link_expert" && !selectedUser)}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-md cursor-pointer"
                  >
                    <span>Review &amp; Confirm</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
