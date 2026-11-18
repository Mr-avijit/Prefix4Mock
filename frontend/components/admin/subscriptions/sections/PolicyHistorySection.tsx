// frontend/components/admin/subscriptions/sections/PolicyHistorySection.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  History,
  GraduationCap,
  BookOpen,
  RefreshCw,
  GitCompare,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Clock,
  User,
  Info,
} from "lucide-react";
import toast from "react-hot-toast";
import { AdminSubscriptionApiService } from "@/lib/services/admin-subscription.service";
import { RoleType, TrialPolicyRevision } from "@/types/admin-subscription";

export default function PolicyHistorySection() {
  const [selectedRole, setSelectedRole] = useState<RoleType>("student");
  const [revisions, setRevisions] = useState<TrialPolicyRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Comparison State
  const [compareRevIdA, setCompareRevIdA] = useState<string>("");
  const [compareRevIdB, setCompareRevIdB] = useState<string>("");

  const loadHistory = async (role: RoleType, isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const data = await AdminSubscriptionApiService.getTrialPolicyHistory(role);
      setRevisions(data);
      if (data.length >= 2) {
        setCompareRevIdA(data[0].id);
        setCompareRevIdB(data[1].id);
      } else if (data.length === 1) {
        setCompareRevIdA(data[0].id);
        setCompareRevIdB("");
      } else {
        setCompareRevIdA("");
        setCompareRevIdB("");
      }
    } catch (err: any) {
      console.error("[PolicyHistorySection] Load error:", err);
      toast.error(err?.message || "Failed to load policy revision history.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadHistory(selectedRole);
  }, [selectedRole]);

  const revA = revisions.find((r) => r.id === compareRevIdA);
  const revB = revisions.find((r) => r.id === compareRevIdB);

  const renderDiffRow = (fieldLabel: string, valA: any, valB: any) => {
    const isDiff = valA !== valB;
    return (
      <tr className={`border-b border-border/50 text-xs ${isDiff ? "bg-amber-500/5 font-semibold" : ""}`}>
        <td className="py-2.5 px-4 text-muted-foreground">{fieldLabel}</td>
        <td className="py-2.5 px-4 font-mono text-foreground">
          {valA !== undefined && valA !== null ? String(valA) : "—"}
        </td>
        <td className="py-2.5 px-4 font-mono">
          {isDiff ? (
            <span className="text-primary font-bold inline-flex items-center gap-1.5">
              {String(valB)}
              <span className="text-[10px] uppercase tracking-wider bg-primary/10 text-primary px-1.5 py-0.2 rounded font-sans">
                Changed
              </span>
            </span>
          ) : (
            <span className="text-foreground">{String(valB)}</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-6">
      {/* Role Selection & Refresh Bar */}
      <div className="bg-card border border-border rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedRole("student")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
              selectedRole === "student"
                ? "bg-primary text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Student Revisions
          </button>
          <button
            type="button"
            onClick={() => setSelectedRole("aspirant")}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
              selectedRole === "aspirant"
                ? "bg-primary text-white shadow-xs"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Aspirant Revisions
          </button>
        </div>

        <button
          onClick={() => loadHistory(selectedRole, true)}
          disabled={refreshing}
          className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors text-xs flex items-center gap-1.5 self-end sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Revision Comparison Tool */}
      {revisions.length >= 2 && revA && revB && (
        <div className="bg-card border border-border rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <h3 className="font-bold text-foreground text-sm flex items-center gap-2">
                <GitCompare className="w-4 h-4 text-primary" />
                Revision Side-by-Side Comparison
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Analyze configuration deltas between any two published policy revisions
              </p>
            </div>

            {/* Revision Selectors */}
            <div className="flex items-center gap-2">
              <select
                value={compareRevIdA}
                onChange={(e) => setCompareRevIdA(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-border bg-background text-foreground font-mono"
              >
                {revisions.map((r) => (
                  <option key={r.id} value={r.id}>
                    Rev #{r.revisionNumber} {r.isCurrentActive ? "(Active)" : ""}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground font-bold">vs</span>
              <select
                value={compareRevIdB}
                onChange={(e) => setCompareRevIdB(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-xl border border-border bg-background text-foreground font-mono"
              >
                {revisions.map((r) => (
                  <option key={r.id} value={r.id}>
                    Rev #{r.revisionNumber} {r.isCurrentActive ? "(Active)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Diff Table */}
          <div className="border border-border rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-2.5 px-4">Parameter</th>
                  <th className="py-2.5 px-4">Rev #{revA.revisionNumber}</th>
                  <th className="py-2.5 px-4">Rev #{revB.revisionNumber}</th>
                </tr>
              </thead>
              <tbody>
                {renderDiffRow(
                  "Policy Status",
                  revA.isEnabled ? "Enabled" : "Disabled",
                  revB.isEnabled ? "Enabled" : "Disabled"
                )}
                {renderDiffRow("Duration", `${revA.durationDays} days`, `${revB.durationDays} days`)}
                {renderDiffRow(
                  "Mock Quota",
                  `${revA.mockQuota} attempts`,
                  `${revB.mockQuota} attempts`
                )}
                {renderDiffRow(
                  "Quiz Quota",
                  `${revA.quizQuota} attempts`,
                  `${revB.quizQuota} attempts`
                )}
                {renderDiffRow("Change Summary", revA.changeSummary || "—", revB.changeSummary || "—")}
                {renderDiffRow(
                  "Published At",
                  new Date(revA.createdAt).toLocaleDateString(),
                  new Date(revB.createdAt).toLocaleDateString()
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Revision History Chronological Table */}
      <div className="bg-card border border-border rounded-2xl shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div>
            <h4 className="font-bold text-foreground text-sm flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              Complete {selectedRole === "student" ? "Student" : "Aspirant"} Policy Revisions
            </h4>
            <p className="text-xs text-muted-foreground mt-0.5">
              Read-only immutable historical log ({revisions.length} published)
            </p>
          </div>
        </div>

        {loading ? (
          <div className="p-12 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 bg-muted/40 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : revisions.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <History className="w-8 h-8 text-muted-foreground mx-auto" />
            <h5 className="text-sm font-bold text-foreground">No Historical Revisions</h5>
            <p className="text-xs text-muted-foreground">
              No revisions have been published for {selectedRole} users yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted/50 border-b border-border font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="py-3 px-4">Revision #</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Duration</th>
                  <th className="py-3 px-4">Mock Quota</th>
                  <th className="py-3 px-4">Quiz Quota</th>
                  <th className="py-3 px-4">Change Summary</th>
                  <th className="py-3 px-4">Publisher</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {revisions.map((rev) => (
                  <tr
                    key={rev.id}
                    className={`hover:bg-muted/30 transition-colors ${
                      rev.isCurrentActive ? "bg-primary/5 font-semibold" : ""
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="font-bold text-foreground">Rev #{rev.revisionNumber}</span>
                        {rev.isCurrentActive && (
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            Currently Active
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                          rev.isEnabled
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {rev.isEnabled ? "Enabled" : "Disabled"}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-mono">{rev.durationDays} days</td>
                    <td className="py-3.5 px-4 font-mono">{rev.mockQuota} attempts</td>
                    <td className="py-3.5 px-4 font-mono">{rev.quizQuota} attempts</td>

                    <td className="py-3.5 px-4 max-w-sm truncate text-muted-foreground">
                      {rev.changeSummary || "—"}
                    </td>

                    <td className="py-3.5 px-4 font-mono text-muted-foreground">
                      {rev.createdBy?.email || "Admin"}
                    </td>

                    <td className="py-3.5 px-4 text-muted-foreground">
                      {new Date(rev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

