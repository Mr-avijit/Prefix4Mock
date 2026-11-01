"use client";

import React, { useEffect, useState } from "react";
import { Users, GraduationCap, Award, Shield, UserCheck, CheckCircle2, RefreshCw } from "lucide-react";
import { AudienceType } from "@/types/announcements";
import { getTaxonomyForTargeting, getDynamicTargetRecipientCount } from "@/lib/actions/announcements";

interface Step2AudienceProps {
  audienceType: AudienceType;
  setAudienceType: (v: AudienceType) => void;
  targetId: string | null;
  setTargetId: (v: string | null) => void;
  specificUserIds: string[];
  setSpecificUserIds: React.Dispatch<React.SetStateAction<string[]>>;
}

export default function Step2Audience({
  audienceType,
  setAudienceType,
  targetId,
  setTargetId,
  specificUserIds,
  setSpecificUserIds,
}: Step2AudienceProps) {
  const [classes, setClasses] = useState<{ id: string; name: string; code?: string }[]>([]);
  const [exams, setExams] = useState<{ id: string; name: string; code?: string }[]>([]);
  const [users, setUsers] = useState<{ id: string; name: string; email: string }[]>([]);
  const [isLoadingTaxonomy, setIsLoadingTaxonomy] = useState(true);

  const [recipientCount, setRecipientCount] = useState<number | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [userSearchTerm, setUserSearchTerm] = useState("");

  // Load database taxonomy (classes, exams, users)
  useEffect(() => {
    async function loadTaxonomy() {
      setIsLoadingTaxonomy(true);
      try {
        const data = await getTaxonomyForTargeting();
        setClasses(data.classes);
        setExams(data.exams);
        setUsers(data.users);
      } catch (err) {
        console.error("Failed to load targeting taxonomy:", err);
      } finally {
        setIsLoadingTaxonomy(false);
      }
    }
    loadTaxonomy();
  }, []);

  // Calculate dynamic recipient count when audience options change
  useEffect(() => {
    let isMounted = true;
    async function calculateCount() {
      setIsCalculating(true);
      try {
        const count = await getDynamicTargetRecipientCount(audienceType, targetId, specificUserIds);
        if (isMounted) setRecipientCount(count);
      } catch (err) {
        console.error("Failed to calculate recipient count:", err);
      } finally {
        if (isMounted) setIsCalculating(false);
      }
    }

    calculateCount();
    return () => {
      isMounted = false;
    };
  }, [audienceType, targetId, specificUserIds]);

  const audienceOptions: { id: AudienceType; label: string; icon: any; description: string }[] = [
    { id: "all", label: "Everyone", icon: Users, description: "All registered active users across the platform" },
    { id: "student", label: "Students", icon: GraduationCap, description: "Academic K-12 students (Optionally target specific class)" },
    { id: "aspirant", label: "Aspirants", icon: Award, description: "Competitive exam preparation candidates (Optionally target exam)" },
    { id: "expert", label: "Experts", icon: Shield, description: "Verified faculty, paper setters, and experts" },
    { id: "specific_users", label: "Specific Users", icon: UserCheck, description: "Directly select individual target user accounts" },
  ];

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(userSearchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearchTerm.toLowerCase())
  );

  const toggleUserSelection = (userId: string) => {
    setSpecificUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div>
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block mb-2">
          Select Target Audience Group
        </label>

        {/* Audience Option Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {audienceOptions.map((opt) => {
            const Icon = opt.icon;
            const isSelected = audienceType === opt.id;

            return (
              <div
                key={opt.id}
                onClick={() => {
                  setAudienceType(opt.id);
                  setTargetId(null);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? "bg-indigo-500/10 border-indigo-500 text-indigo-900 dark:text-indigo-200 shadow-xs"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-lg ${
                      isSelected
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </h4>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {opt.description}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Target Selectors */}
      {audienceType === "student" && (
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
            Target Class (Optional)
          </label>
          <select
            value={targetId || ""}
            onChange={(e) => setTargetId(e.target.value || null)}
            className="w-full p-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="">All Classes (All Students)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>
        </div>
      )}

      {audienceType === "aspirant" && (
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
            Target Exam (Optional)
          </label>
          <select
            value={targetId || ""}
            onChange={(e) => setTargetId(e.target.value || null)}
            className="w-full p-2.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
          >
            <option value="">All Exams (All Aspirants)</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({ex.code})
              </option>
            ))}
          </select>
        </div>
      )}

      {audienceType === "specific_users" && (
        <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
            Search & Select Users ({specificUserIds.length} Selected)
          </label>

          <input
            type="text"
            value={userSearchTerm}
            onChange={(e) => setUserSearchTerm(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
          />

          <div className="max-h-40 overflow-y-auto no-scrollbar space-y-1.5 pr-1">
            {filteredUsers.map((u) => {
              const isSelected = specificUserIds.includes(u.id);
              return (
                <div
                  key={u.id}
                  onClick={() => toggleUserSelection(u.id)}
                  className={`flex items-center justify-between p-2 rounded-lg text-xs cursor-pointer ${
                    isSelected
                      ? "bg-indigo-500/10 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300"
                      : "bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 hover:bg-slate-100"
                  }`}
                >
                  <div>
                    <div className="font-bold">{u.name}</div>
                    <div className="text-[10px] text-slate-400">{u.email}</div>
                  </div>
                  {isSelected && <CheckCircle2 className="w-4 h-4 text-indigo-600" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DYNAMIC RECIPIENT COUNT SUMMARY CARD */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-500/10 to-indigo-600/5 border border-indigo-500/20 flex items-center justify-between">
        <div className="space-y-0.5">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
            Real DB Recipient Calculation
          </span>
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
            Audience: <span className="capitalize">{audienceType.replace("_", " ")}</span>
            {targetId && (
              <span className="ml-1 text-indigo-600 dark:text-indigo-400">
                • Target Filter Applied
              </span>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          {isCalculating ? (
            <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Calculating...</span>
            </div>
          ) : (
            <div>
              <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                {recipientCount ?? 0}
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 ml-1">
                Recipients
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
