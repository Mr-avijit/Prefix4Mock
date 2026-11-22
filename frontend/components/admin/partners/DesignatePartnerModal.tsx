"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Search,
  UserCheck,
  Percent,
  Mail,
  Phone,
  FileText,
  AlertCircle,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  User,
} from "lucide-react";
import toast from "react-hot-toast";

interface EligibleUser {
  id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  role?: string;
}

interface DesignatePartnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function DesignatePartnerModal({
  isOpen,
  onClose,
  onSuccess,
}: DesignatePartnerModalProps) {
  // Candidate Search State
  const [userSearch, setUserSearch] = useState("");
  const [candidateList, setCandidateList] = useState<EligibleUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<EligibleUser | null>(null);

  // Form Fields State
  const [partnerCode, setPartnerCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [sharePercentage, setSharePercentage] = useState("10.00");
  const [adminNotes, setAdminNotes] = useState("");

  // Submission State
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Search users with debounce
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const queryParams = new URLSearchParams({
          limit: "15",
          ...(userSearch.trim() ? { search: userSearch.trim() } : {}),
        });
        const res = await fetch(`/api/admin/partners/eligible-users?${queryParams.toString()}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setCandidateList(json.data);
        } else {
          setCandidateList([]);
        }
      } catch (err: any) {
        setCandidateList([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [userSearch, isOpen]);

  // When a user is selected, populate sensible defaults
  const handleSelectUser = (user: EligibleUser) => {
    setSelectedUser(user);
    setContactEmail(user.email);
    const namePart = (user.first_name || user.email.split("@")[0] || "PARTNER")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    setPartnerCode(`PTR_${namePart}_${Math.floor(100 + Math.random() * 900)}`);
    setDisplayName(
      user.first_name
        ? `${user.first_name} ${user.last_name || ""}`.trim() + " Partner Program"
        : `${user.email.split("@")[0]} Partner`
    );
    setFormError(null);
  };

  const handleReset = () => {
    setSelectedUser(null);
    setUserSearch("");
    setPartnerCode("");
    setDisplayName("");
    setContactEmail("");
    setContactPhone("");
    setSharePercentage("10.00");
    setAdminNotes("");
    setFormError(null);
  };

  const handleClose = () => {
    handleReset();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedUser) {
      setFormError("Please search and select an eligible user first.");
      return;
    }

    if (!partnerCode.trim()) {
      setFormError("Partner Code is required.");
      return;
    }

    if (!displayName.trim()) {
      setFormError("Display Name is required.");
      return;
    }

    if (!contactEmail.trim()) {
      setFormError("Contact Email is required.");
      return;
    }

    const shareNum = parseFloat(sharePercentage);
    if (isNaN(shareNum) || shareNum < 0 || shareNum > 100) {
      setFormError("Share percentage must be a number between 0% and 100%.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          partnerCode: partnerCode.trim().toUpperCase(),
          displayName: displayName.trim(),
          contactEmail: contactEmail.trim().toLowerCase(),
          contactPhone: contactPhone.trim() || undefined,
          sharePercentage: shareNum,
          notes: adminNotes.trim() || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Failed to designate partner.");
      }

      toast.success(`Partner "${json.data?.display_name || displayName}" designated successfully!`);
      handleReset();
      onSuccess();
      onClose();
    } catch (err: any) {
      setFormError(err.message || "An unexpected error occurred during partner designation.");
      toast.error(err.message || "Failed to designate partner.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-muted/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Designate New Partner</h2>
              <p className="text-xs text-muted-foreground">
                Assign an existing Prefix4Mock user as an authorized revenue partner.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {formError && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Step 1: Select Existing User */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
              Step 1: Select Eligible Prefix4Mock User
            </label>

            {!selectedUser ? (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by email, name, or role..."
                    className="w-full pl-9 pr-4 py-2.5 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                  />
                  {searchingUsers && (
                    <Loader2 className="w-4 h-4 absolute right-3 top-3 text-purple-500 animate-spin" />
                  )}
                </div>

                {/* Candidate Results */}
                <div className="max-h-40 overflow-y-auto border border-border rounded-xl divide-y divide-border bg-muted/20">
                  {candidateList.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      {searchingUsers ? "Searching users..." : "No eligible users found (or all matching users are already partners)."}
                    </div>
                  ) : (
                    candidateList.map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => handleSelectUser(cand)}
                        className="w-full text-left p-3 hover:bg-purple-500/5 transition-colors flex items-center justify-between group cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center text-muted-foreground group-hover:bg-purple-500/20 group-hover:text-purple-600 transition-colors">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-foreground group-hover:text-purple-600">
                              {cand.first_name ? `${cand.first_name} ${cand.last_name || ""}` : cand.email}
                            </div>
                            <div className="text-[11px] text-muted-foreground">{cand.email}</div>
                          </div>
                        </div>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-secondary text-muted-foreground border border-border">
                          {cand.role || "user"}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-foreground">
                      {selectedUser.first_name ? `${selectedUser.first_name} ${selectedUser.last_name || ""}` : selectedUser.email}
                    </div>
                    <div className="text-[11px] text-purple-700 dark:text-purple-300">
                      User ID: {selectedUser.id} &bull; Role: {selectedUser.role || "student"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUser(null)}
                  className="text-xs text-purple-600 dark:text-purple-400 font-bold hover:underline cursor-pointer"
                >
                  Change User
                </button>
              </div>
            )}
          </div>

          {/* Step 2: Configuration */}
          <div className="space-y-4 pt-2 border-t border-border">
            <label className="text-xs font-bold text-foreground uppercase tracking-wider block">
              Step 2: Partner Configuration & Financial Share
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  Partner Code <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={partnerCode}
                  onChange={(e) => setPartnerCode(e.target.value.toUpperCase())}
                  placeholder="e.g. TECH_EDU_10"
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
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  Contact Email <span className="text-destructive">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="partner@domain.com"
                    className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-background border border-border focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500"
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
                  Commission percentage allocated to this partner on successful coupon-attributed transactions.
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
                <strong className="text-foreground">Role Coexistence Protected:</strong> Designating a user (including an active Expert) as a Partner does not change or alter their existing operational permissions. Experts continue to have full access to educator studios and their default login destination remains the Expert Dashboard.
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
              disabled={submitting || !selectedUser}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-all shadow-md cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Designating...</span>
                </>
              ) : (
                <span>Confirm Designation</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
