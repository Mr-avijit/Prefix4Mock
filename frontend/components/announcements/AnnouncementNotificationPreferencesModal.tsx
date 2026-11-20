"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Bell,
  Mail,
  Smartphone,
  CheckCircle2,
  Clock,
  Sparkles,
  BookOpen,
  GraduationCap,
  Lightbulb,
  Award,
  Users,
  ShieldCheck,
  Compass,
} from "lucide-react";
import { AnnouncementNotificationPreferences } from "@/types/announcements";
import {
  getAnnouncementNotificationPreferences,
  updateAnnouncementNotificationPreferences,
} from "@/lib/actions/announcements";
import toast from "react-hot-toast";

interface AnnouncementNotificationPreferencesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AnnouncementNotificationPreferencesModal({
  isOpen,
  onClose,
}: AnnouncementNotificationPreferencesModalProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [prefs, setPrefs] = useState<AnnouncementNotificationPreferences>({
    announcement_alerts: true,
    in_app_enabled: true,
    email_enabled: true,
    push_enabled: true,
    digest_frequency: "immediate",
    category_preferences: {
      academic: true,
      exam_syllabus: true,
      exam_strategy: true,
      expert_insights: true,
      study_tips: true,
      learning_resources: true,
      career_guidance: true,
      community: true,
      system: true,
    },
  });

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    setIsLoading(true);
    getAnnouncementNotificationPreferences()
      .then((data) => {
        if (data) setPrefs(data);
      })
      .catch(() => {
        toast.error("Could not load notification preferences.");
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateAnnouncementNotificationPreferences(prefs);
      toast.success("Notification preferences saved successfully.");
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to update preferences.");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleCategory = (cat: keyof AnnouncementNotificationPreferences["category_preferences"]) => {
    setPrefs((prev) => ({
      ...prev,
      category_preferences: {
        ...prev.category_preferences,
        [cat]: !prev.category_preferences[cat],
      },
    }));
  };

  if (!isOpen) return null;

  const categoriesConfig: {
    id: keyof AnnouncementNotificationPreferences["category_preferences"];
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "academic", label: "Academic Notices", description: "Classes, assignments, and curriculum updates", icon: BookOpen },
    { id: "exam_syllabus", label: "Exam & Syllabus", description: "Exam dates, syllabus changes, and pattern shifts", icon: GraduationCap },
    { id: "exam_strategy", label: "Exam Strategy", description: "Proven techniques and preparation roadmaps", icon: Compass },
    { id: "expert_insights", label: "Expert Insights", description: "Subject matter expert analyses and commentary", icon: Award },
    { id: "study_tips", label: "Study Tips", description: "Efficiency habits, revision methods, and memory tips", icon: Lightbulb },
    { id: "learning_resources", label: "Learning Resources", description: "Free study material, cheat sheets, and PYQs", icon: Sparkles },
    { id: "career_guidance", label: "Career Guidance", description: "Educational paths and professional career advice", icon: Compass },
    { id: "community", label: "Community Announcements", description: "Peer discussions, seminars, and live webinars", icon: Users },
    { id: "system", label: "System & Platform", description: "Maintenance, new features, and version updates", icon: ShieldCheck },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preferences-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="w-full max-w-xl max-h-[90vh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 id="preferences-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                Announcement Notifications
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Customize delivery channels and topic categories
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preferences modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-slate-200">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Loading preferences...
            </div>
          ) : (
            <>
              {/* Master Announcement Alert Switch */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Enable Announcement Notifications
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Receive in-app alerts and notifications when announcements are published
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Enable announcement notifications"
                  checked={prefs.announcement_alerts}
                  onChange={(e) => setPrefs({ ...prefs, announcement_alerts: e.target.checked })}
                  className="w-5 h-5 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                />
              </div>

              {/* Delivery Channels */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Delivery Channels
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <Bell className="w-4 h-4 text-indigo-500" />
                      In-App
                    </span>
                    <input
                      type="checkbox"
                      checked={prefs.in_app_enabled}
                      onChange={(e) => setPrefs({ ...prefs, in_app_enabled: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <label className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <Mail className="w-4 h-4 text-emerald-500" />
                      Email
                    </span>
                    <input
                      type="checkbox"
                      checked={prefs.email_enabled}
                      onChange={(e) => setPrefs({ ...prefs, email_enabled: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>

                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/20 opacity-75">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                      <Smartphone className="w-4 h-4 text-purple-400" />
                      Push
                      <span className="text-[9px] font-bold tracking-wider uppercase bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded">
                        Coming Soon
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={false}
                      disabled
                      title="Push notifications provider not yet connected"
                      className="w-4 h-4 rounded text-slate-400 cursor-not-allowed opacity-50"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Frequency */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Notification Schedule
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    Immediate alerts active
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPrefs({ ...prefs, digest_frequency: "immediate" })}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      prefs.digest_frequency === "immediate"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    Immediate
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPrefs({ ...prefs, digest_frequency: "daily_digest" });
                      toast("Daily digest scheduler will activate in a future update.", { icon: "ℹ️" });
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      prefs.digest_frequency === "daily_digest"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span>Daily Digest</span>
                    <span className="text-[9px] opacity-75 font-normal">(Coming Soon)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPrefs({ ...prefs, digest_frequency: "weekly" });
                      toast("Weekly summary scheduler will activate in a future update.", { icon: "ℹ️" });
                    }}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                      prefs.digest_frequency === "weekly"
                        ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                        : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span>Weekly</span>
                    <span className="text-[9px] opacity-75 font-normal">(Coming Soon)</span>
                  </button>
                </div>
              </div>

              {/* Granular Category Preferences */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Categories You Follow
                </h4>
                <div className="space-y-2">
                  {categoriesConfig.map((cat) => {
                    const Icon = cat.icon;
                    const isEnabled = prefs.category_preferences[cat.id];
                    return (
                      <div
                        key={cat.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isEnabled}
                        aria-label={`Toggle notifications for ${cat.label}`}
                        onClick={() => toggleCategory(cat.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleCategory(cat.id);
                          }
                        }}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 flex items-center justify-between gap-3 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      >
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{cat.label}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">{cat.description}</p>
                          </div>
                        </div>

                        <input
                          type="checkbox"
                          checked={isEnabled}
                          aria-label={cat.label}
                          onChange={() => {}}
                          className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer pointer-events-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md hover:shadow-indigo-500/25 transition-all cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isSaving ? "Saving..." : "Save Preferences"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
