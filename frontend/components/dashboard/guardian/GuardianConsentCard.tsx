"use client";

import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Mail,
  Phone,
  User,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Clock,
  Lock,
  Info,
  ExternalLink,
  XCircle,
} from "lucide-react";

interface GuardianConsentCardProps {
  userClassification?: string;
  onStatusChange?: (status: any) => void;
}

export function GuardianConsentCard({ userClassification, onStatusChange }: GuardianConsentCardProps) {
  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form states
  const [guardianName, setGuardianName] = useState("");
  const [relationship, setRelationship] = useState<"parent" | "legal_guardian" | "authorized_representative">("parent");
  const [contactType, setContactType] = useState<"email" | "phone">("email");
  const [contactValue, setContactValue] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [revokeReason, setRevokeReason] = useState("");
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);

  // If user is classified as ADULT, hide the component completely
  if (userClassification === "ADULT") {
    return null;
  }

  // Fetch guardian status
  const fetchStatus = async () => {
    try {
      setStatusLoading(true);
      setError(null);
      const res = await fetch("/api/guardian/status");
      const data = await res.json();
      if (res.ok && data.success) {
        setStatus(data.data);
        if (onStatusChange) onStatusChange(data.data);

        // Pre-fill fields if relationship exists
        if (data.data?.relationship) {
          setGuardianName(data.data.relationship.guardianName || "");
          setRelationship(data.data.relationship.relationshipType || "parent");
          setContactType(data.data.relationship.contactType || "email");
        }

        // Set cooldown if applicable
        if (data.data?.activeChallenge?.resendAvailableAt) {
          const resendAt = new Date(data.data.activeChallenge.resendAvailableAt).getTime();
          const now = Date.now();
          if (resendAt > now) {
            setCooldownSeconds(Math.ceil((resendAt - now) / 1000));
          }
        }
      } else {
        if (data.error !== "FORBIDDEN_ADULT") {
          setError(data.message || "Failed to load guardian status.");
        }
      }
    } catch (err: any) {
      setError("Network error while loading guardian status.");
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    if (userClassification === "MINOR" || !userClassification) {
      fetchStatus();
    } else {
      setStatusLoading(false);
    }
  }, [userClassification]);

  // Resend cooldown timer ticker
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const interval = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownSeconds]);

  // Initiate verification
  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const payload: Record<string, any> = {
        guardianName,
        relationship,
        contactEmail: contactType === "email" ? contactValue : undefined,
        contactPhone: contactType === "phone" ? contactValue : undefined,
      };

      const res = await fetch("/api/guardian/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setSuccessMsg(data.message || "Verification code sent to guardian.");
        setIsEditingContact(false);
        setOtpToken("");
        setCooldownSeconds(60);
        await fetchStatus();
      } else {
        setError(data.message || data.error || "Failed to send verification code.");
      }
    } catch (err: any) {
      setError("Network error while initiating verification.");
    } finally {
      setLoading(false);
    }
  };

  // Resend code
  const handleResend = async () => {
    if (cooldownSeconds > 0) return;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/guardian/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setSuccessMsg(data.message || "New verification code sent.");
        setCooldownSeconds(60);
        await fetchStatus();
      } else {
        setError(data.message || data.error || "Failed to resend code.");
      }
    } catch (err: any) {
      setError("Network error while resending code.");
    } finally {
      setLoading(false);
    }
  };

  // Verify contact OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/guardian/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ otpToken }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setSuccessMsg(data.message || "Guardian contact channel verified. Consent link dispatched directly to guardian.");
        setOtpToken("");
        await fetchStatus();
      } else {
        setError(data.message || data.error || "Verification failed. Please check the code.");
      }
    } catch (err: any) {
      setError("Network error while verifying code.");
    } finally {
      setLoading(false);
    }
  };

  // Revoke consent
  const handleRevokeConsent = async () => {
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/guardian/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: revokeReason || "Revoked by user or guardian request" }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setSuccessMsg(data.message || "Guardian consent revoked successfully.");
        setShowRevokeModal(false);
        setRevokeReason("");
        await fetchStatus();
      } else {
        setError(data.message || data.error || "Failed to revoke consent.");
      }
    } catch (err: any) {
      setError("Network error while revoking consent.");
    } finally {
      setLoading(false);
    }
  };

  // Safe Non-Restrictive Notice for AGE_UNKNOWN
  if (userClassification === "AGE_UNKNOWN") {
    return (
      <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl flex items-start gap-3">
        <Info className="text-indigo-500 shrink-0 mt-0.5" size={18} />
        <div>
          <h5 className="text-xs font-bold text-slate-800 dark:text-slate-200">Date of Birth & Guardian Verification</h5>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            Your date of birth has not been recorded yet. If you are under 18 years of age, guardian verification will be required for upcoming features. You can provide your date of birth anytime by editing your profile.
          </p>
        </div>
      </div>
    );
  }

  const currentState = status?.state || "NOT_STARTED";

  return (
    <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">Guardian Verification & Consent</h4>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
                Minor (&lt;18)
              </span>
            </div>
            <p className="text-xs text-slate-500">Parental / legal guardian verification and explicit authorization.</p>
          </div>
        </div>

        {/* State Badge */}
        <div>
          {currentState === "CONSENT_GRANTED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold">
              <CheckCircle2 size={13} />
              Consent Granted
            </span>
          )}
          {currentState === "CONSENT_DECLINED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-full text-xs font-bold">
              <XCircle size={13} />
              Consent Declined
            </span>
          )}
          {currentState === "CONSENT_REVOKED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-full text-xs font-bold">
              <AlertCircle size={13} />
              Consent Revoked
            </span>
          )}
          {currentState === "GUARDIAN_CONTACT_VERIFIED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 rounded-full text-xs font-bold">
              <Clock size={13} />
              Awaiting Guardian Approval
            </span>
          )}
          {currentState === "GUARDIAN_CONTACT_PENDING" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 rounded-full text-xs font-bold">
              <Clock size={13} />
              Code Sent — Pending Verification
            </span>
          )}
          {currentState === "VERIFICATION_EXPIRED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-full text-xs font-bold">
              <Clock size={13} />
              Code Expired
            </span>
          )}
          {currentState === "VERIFICATION_FAILED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-full text-xs font-bold">
              <Lock size={13} />
              Attempts Exceeded
            </span>
          )}
          {currentState === "NOT_STARTED" && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full text-xs font-bold">
              Not Started
            </span>
          )}
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* WORKFLOW VIEW 1: NOT_STARTED or EDITING CONTACT */}
      {(currentState === "NOT_STARTED" || isEditingContact) && (
        <form onSubmit={handleInitiate} className="space-y-4">
          <p className="text-xs text-slate-500 leading-relaxed">
            Please register your parent or legal guardian's contact details. A 6-digit confirmation code will be sent to verify the channel, after which a secure authorization link will be sent directly to your guardian.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                Guardian Full Name
              </label>
              <div className="relative">
                <User size={14} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Sharma"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                Relationship
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as any)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
              >
                <option value="parent">Parent (Mother / Father)</option>
                <option value="legal_guardian">Legal Guardian</option>
                <option value="authorized_representative">Authorized Legal Representative</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Contact Method
              </label>
              <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-900 text-xs">
                <button
                  type="button"
                  onClick={() => { setContactType("email"); setContactValue(""); }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    contactType === "email"
                      ? "bg-white dark:bg-slate-800 shadow-sm text-indigo-600 dark:text-indigo-400"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => { setContactType("phone"); setContactValue(""); }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    contactType === "phone"
                      ? "bg-white dark:bg-slate-800 shadow-sm text-indigo-600 dark:text-indigo-400"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Mobile Phone
                </button>
              </div>
            </div>

            <div className="relative">
              {contactType === "email" ? (
                <>
                  <Mail size={14} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="guardian.email@example.com"
                    value={contactValue}
                    onChange={(e) => setContactValue(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </>
              ) : (
                <>
                  <Phone size={14} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={contactValue}
                    onChange={(e) => setContactValue(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
            >
              {loading && <RefreshCw size={12} className="animate-spin" />}
              Send Verification Code
            </button>
            {isEditingContact && (
              <button
                type="button"
                onClick={() => setIsEditingContact(false)}
                className="px-3 py-2 text-slate-500 hover:text-slate-700 text-xs font-medium"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {/* WORKFLOW VIEW 2: GUARDIAN_CONTACT_PENDING / VERIFICATION_EXPIRED / FAILED */}
      {(currentState === "GUARDIAN_CONTACT_PENDING" ||
        currentState === "VERIFICATION_EXPIRED" ||
        currentState === "VERIFICATION_FAILED") &&
        !isEditingContact && (
          <div className="space-y-4">
            <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-slate-400 block">Guardian Contact</span>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {status?.relationship?.guardianName} ({status?.relationship?.maskedContact})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsEditingContact(true)}
                className="text-xs text-indigo-600 hover:text-indigo-700 font-bold"
              >
                Change Contact
              </button>
            </div>

            {currentState === "GUARDIAN_CONTACT_PENDING" && (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                  Enter 6-Digit Verification Code Sent to Guardian
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={otpToken}
                    onChange={(e) => setOtpToken(e.target.value.replace(/\D/g, ""))}
                    className="w-36 px-3 py-2 text-center text-sm font-black tracking-widest rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={loading || otpToken.length !== 6}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Confirm Channel
                  </button>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-500 pt-1">
                  <span>
                    Attempts left:{" "}
                    <strong className="text-slate-700 dark:text-slate-300">
                      {status?.activeChallenge?.attemptsRemaining ?? 5}
                    </strong>
                  </span>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={loading || cooldownSeconds > 0}
                    className="text-indigo-600 hover:text-indigo-700 font-bold disabled:opacity-50"
                  >
                    {cooldownSeconds > 0 ? `Resend code in ${cooldownSeconds}s` : "Resend Code"}
                  </button>
                </div>
              </form>
            )}

            {currentState === "VERIFICATION_EXPIRED" && (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={loading || cooldownSeconds > 0}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
                >
                  Request New Code
                </button>
              </div>
            )}

            {currentState === "VERIFICATION_FAILED" && (
              <div className="space-y-2">
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Maximum verification attempts reached. Please re-initiate contact verification.
                </p>
                <button
                  type="button"
                  onClick={() => setIsEditingContact(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
                >
                  Re-enter Guardian Info
                </button>
              </div>
            )}
          </div>
        )}

      {/* WORKFLOW VIEW 3: GUARDIAN_CONTACT_VERIFIED — AWAITING GUARDIAN APPROVAL */}
      {currentState === "GUARDIAN_CONTACT_VERIFIED" && (
        <div className="space-y-4">
          <div className="p-4 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Guardian Contact Channel Verified
                </span>
              </div>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                Pending Guardian Action
              </span>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              A secure authorization link has been dispatched directly to your guardian ({status?.relationship?.guardianName} at {status?.relationship?.maskedContact}). To ensure genuine consent authenticity, your parent or legal guardian must review the policy and explicitly grant consent from their link.
            </p>

            <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-medium">Policy Version: POL-GUARDIAN-CONSENT-2026.1</span>
              <span className="text-amber-600 dark:text-amber-400 font-bold">Awaiting Guardian Decision</span>
            </div>
          </div>
        </div>
      )}

      {/* WORKFLOW VIEW 4: CONSENT_GRANTED */}
      {currentState === "CONSENT_GRANTED" && (
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Guardian Consent Explicitly Granted
                </span>
              </div>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                {status?.consent?.policyVersion || "POL-GUARDIAN-CONSENT-2026.1"}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Guardian</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {status?.relationship?.guardianName}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Contact</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {status?.relationship?.maskedContact}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Granted On</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {status?.consent?.grantedAt ? new Date(status.consent.grantedAt).toLocaleDateString() : "Confirmed"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-400">
              Consent is immutable in audit logs and can be revoked by the guardian at any time.
            </span>
            <button
              type="button"
              onClick={() => setShowRevokeModal(true)}
              className="text-xs text-rose-600 hover:text-rose-700 font-bold"
            >
              Revoke Consent
            </button>
          </div>
        </div>
      )}

      {/* WORKFLOW VIEW 5: CONSENT_DECLINED */}
      {currentState === "CONSENT_DECLINED" && (
        <div className="space-y-3">
          <div className="p-4 bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 rounded-2xl">
            <div className="flex items-center gap-2">
              <XCircle size={16} className="text-rose-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Guardian Consent Request Declined
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Your parent or legal guardian has declined the platform consent request. If this was done in error, you may discuss with your guardian and re-initiate verification.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingContact(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
          >
            Re-initiate Verification
          </button>
        </div>
      )}

      {/* WORKFLOW VIEW 6: CONSENT_REVOKED */}
      {currentState === "CONSENT_REVOKED" && (
        <div className="space-y-3">
          <div className="p-4 bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="text-slate-600" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Guardian Consent Has Been Revoked
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Revocation was recorded on {status?.consent?.revokedAt ? new Date(status.consent.revokedAt).toLocaleDateString() : "recently"}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingContact(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold"
          >
            Re-initiate Guardian Consent
          </button>
        </div>
      )}

      {/* Revocation Confirmation Modal */}
      {showRevokeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertCircle size={20} />
              <h4 className="text-sm font-black">Revoke Guardian Consent</h4>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Are you sure you want to revoke guardian consent? This will record a revocation audit event. Historical consent records remain immutable for legal compliance.
            </p>

            <div>
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block mb-1">
                Reason for Revocation (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Parental withdrawal of consent"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowRevokeModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRevokeConsent}
                disabled={loading}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
              >
                {loading ? "Revoking..." : "Confirm Revocation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
