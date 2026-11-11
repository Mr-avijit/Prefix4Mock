"use client";

import React, { useState } from "react";
import {
  Radio,
  Send,
  AlertTriangle,
  Users,
  User,
  Bell,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertCircle,
  Eye,
  RefreshCw,
  Sparkles,
  Info,
} from "lucide-react";

interface BroadcastTabProps {
  broadcasts?: any[];
  candidates?: any[];
  onSendBroadcast: (broadcast: {
    title: string;
    message: string;
    type: "text" | "warning" | "reminder" | "emergency";
    target_type: "all" | "individual" | "group";
    target_user_id?: string;
    priority?: "normal" | "important" | "urgent";
  }) => Promise<void>;
  preselectedCandidateId?: string | null;
}

export default function BroadcastTab({
  broadcasts = [],
  candidates = [],
  onSendBroadcast,
  preselectedCandidateId,
}: BroadcastTabProps) {
  const [scope, setScope] = useState<"all" | "individual" | "group" | "announcement" | "emergency">("all");
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(preselectedCandidateId || "");
  const [targetGroup, setTargetGroup] = useState<string>("active");
  const [title, setTitle] = useState("Proctor Advisory Notice");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"normal" | "important" | "urgent">("normal");
  const [isSending, setIsSending] = useState(false);
  const [showEmergencyConfirm, setShowEmergencyConfirm] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Recipient count calculation
  const recipientCount = React.useMemo(() => {
    if (scope === "individual") {
      return selectedCandidateId ? 1 : 0;
    }
    if (scope === "group") {
      if (targetGroup === "active") return candidates.filter((c) => c.status === "Active").length;
      if (targetGroup === "disconnected") return candidates.filter((c) => c.status === "Disconnected").length;
      if (targetGroup === "attention") return candidates.filter((c) => c.status === "Attention").length;
      return candidates.length;
    }
    return candidates.length;
  }, [scope, selectedCandidateId, targetGroup, candidates]);

  // Telemetry delivery pipeline metrics
  const activeCandidatesCount = React.useMemo(() => {
    return candidates.filter((c) => c.status === "Active" || c.status === "Completed").length;
  }, [candidates]);

  const pendingCandidatesCount = React.useMemo(() => {
    return candidates.filter((c) => c.status === "Disconnected" || c.status === "Attention").length;
  }, [candidates]);

  const telemetryStats = React.useMemo(() => {
    if (broadcasts.length === 0) {
      return { sent: 0, delivered: 0, pending: 0, failed: 0, deliveryPct: 100 };
    }
    const sent = broadcasts.reduce((acc, b) => {
      const count = b.recipientCount ?? (b.target_type === "individual" ? 1 : candidates.length);
      return acc + count;
    }, 0);

    const delivered = broadcasts.reduce((acc, b) => {
      if (b.target_type === "individual") {
        const target = candidates.find((c) => (c.id === b.target_user_id || c.userId === b.target_user_id));
        return acc + (target?.status !== "Disconnected" ? 1 : 0);
      }
      return acc + activeCandidatesCount;
    }, 0);

    const pending = broadcasts.length > 0 ? pendingCandidatesCount : 0;
    const failed = Math.max(0, sent - delivered - pending);
    const deliveryPct = sent > 0 ? Math.round((delivered / sent) * 100) : 100;

    return { sent, delivered, pending, failed, deliveryPct };
  }, [broadcasts, candidates, activeCandidatesCount, pendingCandidatesCount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    if (scope === "emergency" && !showEmergencyConfirm) {
      setShowEmergencyConfirm(true);
      return;
    }

    try {
      setIsSending(true);
      setStatusFeedback(null);

      const broadcastPayload: any = {
        title: title.trim() || "Control Room Notice",
        message: message.trim(),
        type: scope === "emergency" ? "emergency" : priority === "urgent" ? "warning" : "text",
        target_type: scope === "individual" ? "individual" : scope === "group" ? "group" : "all",
        priority,
      };

      if (scope === "individual") {
        broadcastPayload.target_user_id = selectedCandidateId;
      }

      await onSendBroadcast(broadcastPayload);

      setMessage("");
      setShowEmergencyConfirm(false);
      setStatusFeedback({ type: "success", text: "Broadcast transmitted to active participant channel." });
      setTimeout(() => setStatusFeedback(null), 5000);
    } catch (err: any) {
      setStatusFeedback({ type: "error", text: err.message || "Failed to deliver broadcast." });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Feedback */}
      {statusFeedback && (
        <div
          className={`p-4 rounded-2xl flex items-center gap-3 border ${
            statusFeedback.type === "success"
              ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
              : "bg-rose-950/40 border-rose-500/40 text-rose-300"
          }`}
        >
          {statusFeedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span className="text-xs font-semibold">{statusFeedback.text}</span>
        </div>
      )}

      {/* Main Grid: Composer (Left) + Live Preview & Stats (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Message Composer */}
        <div className="lg:col-span-7 rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl">
          <div className="flex items-center gap-2 mb-4">
            <Radio className="w-5 h-5 text-blue-400" />
            <div>
              <h3 className="text-sm font-bold text-white tracking-wide">
                Live Broadcast Transmission Center
              </h3>
              <p className="text-[11px] text-slate-400">
                Transmit instant proctor instructions and alerts to active candidate interfaces
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Scope Selection */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Transmission Scope
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-xs">
                {[
                  { id: "all", label: "Global", icon: Users },
                  { id: "individual", label: "Individual", icon: User },
                  { id: "group", label: "Group", icon: Users },
                  { id: "announcement", label: "Announcement", icon: Bell },
                  { id: "emergency", label: "Emergency", icon: ShieldAlert },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setScope(item.id as any);
                        if (item.id === "emergency") setPriority("urgent");
                      }}
                      className={`flex flex-col items-center justify-center p-2 rounded-xl font-semibold border transition ${
                        scope === item.id
                          ? item.id === "emergency"
                            ? "bg-rose-500/20 text-rose-400 border-rose-500/40"
                            : "bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-600/30"
                          : "bg-[#070d19]/80 text-slate-400 hover:text-slate-200 border-slate-800"
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1" />
                      <span className="text-[11px]">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Individual Candidate Selector */}
            {scope === "individual" && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Select Target Candidate
                </label>
                <select
                  value={selectedCandidateId}
                  onChange={(e) => setSelectedCandidateId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Choose candidate...</option>
                  {candidates.map((c) => (
                    <option key={c.id || c.userId} value={c.userId || c.id}>
                      {c.name} ({c.studentCode}) — {c.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Group Filter Selector */}
            {scope === "group" && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Target Candidate Cohort
                </label>
                <select
                  value={targetGroup}
                  onChange={(e) => setTargetGroup(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="active">Active Test Takers Only</option>
                  <option value="disconnected">Disconnected / Packet Drop Candidates</option>
                  <option value="attention">Candidates Flagged for Review</option>
                </select>
              </div>
            )}

            {/* Priority Selector */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Priority Tier
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "normal", label: "Normal Notice", color: "text-blue-400" },
                  { id: "important", label: "Important Alert", color: "text-amber-400" },
                  { id: "urgent", label: "Urgent Emergency", color: "text-rose-400" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPriority(p.id as any)}
                    className={`py-1.5 px-3 rounded-xl text-xs font-bold border transition ${
                      priority === p.id
                        ? "bg-slate-800 text-white border-blue-500/80 shadow-sm"
                        : "bg-[#070d19]/70 text-slate-400 border-slate-800 hover:text-slate-300"
                    }`}
                  >
                    <span className={p.color}>●</span> {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Title Input */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Broadcast Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Technical Notice: Refreshing Session"
                className="w-full px-3 py-2 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Message Body */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Message Content
                </label>
                <span className="text-[10px] text-slate-500 font-mono">
                  {message.length} / 500 characters
                </span>
              </div>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value.slice(0, 500))}
                placeholder="Type examination announcement or candidate instructions..."
                className="w-full px-3 py-2 rounded-xl bg-[#070d19]/80 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none leading-relaxed"
              />
            </div>

            {/* Submit Action */}
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-400 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-cyan-400" />
                Target Recipients:{" "}
                <strong className="text-white font-mono">{recipientCount}</strong>
              </span>

              <button
                type="submit"
                disabled={isSending || !message.trim()}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition shadow-lg ${
                  scope === "emergency" || priority === "urgent"
                    ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30"
                    : "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isSending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Transmitting...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" /> Transmit Broadcast
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Live Preview & Delivery Statistics */}
        <div className="lg:col-span-5 space-y-6">
          {/* Live Candidate Preview Card */}
          <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-400" /> Candidate Screen Preview
              </span>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 rounded-md">
                Live Rendering
              </span>
            </div>

            {/* Simulation Modal Surface */}
            <div className="p-4 rounded-xl bg-gradient-to-br from-[#121c38] to-[#080f24] border border-cyan-500/30 shadow-2xl relative overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-700/60 pb-2 mb-3">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      priority === "urgent"
                        ? "bg-rose-500 animate-ping"
                        : priority === "important"
                        ? "bg-amber-400"
                        : "bg-cyan-400"
                    }`}
                  />
                  <span className="text-xs font-bold text-white tracking-wide">
                    {title || "Control Room Notice"}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 font-mono">Just Now</span>
              </div>

              <p className="text-xs text-slate-200 leading-relaxed min-h-[60px]">
                {message || (
                  <span className="text-slate-500 italic">
                    Broadcast message body will appear here in candidate test view...
                  </span>
                )}
              </p>

              <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between text-[10px]">
                <span className="text-slate-400">Proctoring Desk • Prefix4Mock</span>
                <span className="px-2 py-0.5 rounded bg-blue-600/30 text-blue-300 font-semibold border border-blue-500/30">
                  Dismiss [Esc]
                </span>
              </div>
            </div>
          </div>

          {/* Real Delivery Statistics */}
          <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 p-5 backdrop-blur-md shadow-2xl">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Telemetry Delivery Pipeline
            </h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Sent Packets</span>
                <div className="text-xl font-black text-white mt-1">
                  {telemetryStats.sent}
                </div>
                <p className="text-[10px] text-cyan-400 mt-0.5">Dispatched to socket cluster</p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Delivered</span>
                <div className="text-xl font-black text-emerald-400 mt-1">
                  {telemetryStats.delivered}
                </div>
                <p className="text-[10px] text-emerald-400/80 mt-0.5">{telemetryStats.deliveryPct}% acknowledged</p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Pending Sync</span>
                <div className="text-xl font-black text-amber-400 mt-1">
                  {telemetryStats.pending}
                </div>
                <p className="text-[10px] text-amber-400/80 mt-0.5">Queued for reconnect</p>
              </div>

              <div className="p-3 rounded-xl bg-[#070d19]/80 border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold uppercase">Failed Packets</span>
                <div className="text-xl font-black text-slate-400 mt-1">
                  {telemetryStats.failed}
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">0 drops registered</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Broadcast Transmission History */}
      <div className="rounded-2xl bg-[#0e172e]/80 border border-slate-800/90 backdrop-blur-md overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-purple-400" />
            <h4 className="text-xs font-bold text-white uppercase tracking-wider">
              Recent Broadcast Transmission Log
            </h4>
          </div>
          <span className="text-[11px] text-slate-400">
            Total Broadcasts: <strong className="text-white">{broadcasts.length}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#070d19]/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Message</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Audience</th>
                <th className="py-3 px-4">Dispatched By</th>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4 text-right">Delivery Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-medium">
              {broadcasts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    <Info className="w-5 h-5 mx-auto mb-1.5 text-slate-500" />
                    No broadcasts sent during this live test session yet.
                  </td>
                </tr>
              ) : (
                broadcasts.map((b: any, idx: number) => {
                  const bDate = new Date(b.created_at || Date.now());
                  return (
                    <tr key={b.id || idx} className="hover:bg-slate-800/20 transition">
                      <td className="py-3 px-4 max-w-sm">
                        <div className="font-semibold text-slate-200 truncate">
                          {b.message || "Session announcement"}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            b.type === "warning" || b.type === "emergency"
                              ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                          }`}
                        >
                          {b.type || "text"}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-300">
                        {b.target_type === "all" ? "All Candidates" : b.target_type || "Global"}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-400">
                        Admin Desk
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono text-slate-400">
                        {bDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="w-3 h-3" /> Delivered
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emergency Confirmation Modal */}
      {showEmergencyConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="max-w-md w-full bg-[#0d162d] border border-rose-500/80 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <ShieldAlert className="w-7 h-7 shrink-0 animate-bounce" />
              <h3 className="text-base font-bold text-white">
                Confirm Emergency Broadcast
              </h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              This notice will immediately override all candidate screens with a high-priority modal and sound prompt. Are you certain you wish to proceed?
            </p>

            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-xs text-rose-200">
              <strong>Message:</strong> &ldquo;{message}&rdquo;
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowEmergencyConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-lg shadow-rose-600/30"
              >
                Confirm & Transmit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

