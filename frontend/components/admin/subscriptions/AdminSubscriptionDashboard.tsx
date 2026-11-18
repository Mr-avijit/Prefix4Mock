// frontend/components/admin/subscriptions/AdminSubscriptionDashboard.tsx
"use client";

import React, { useState } from "react";
import {
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  GraduationCap,
  Trophy,
  Briefcase,
  History,
  FileText,
  ArrowLeft,
  Users,
} from "lucide-react";
import { Toaster } from "react-hot-toast";

import OverviewSection from "./sections/OverviewSection";
import TrialPolicySection from "./sections/TrialPolicySection";
import FrequencyLimitsSection from "./sections/FrequencyLimitsSection";
import StudentPlansSection from "./sections/StudentPlansSection";
import AspirantPlansSection from "./sections/AspirantPlansSection";
import ExpertPlansSection from "./sections/ExpertPlansSection";
import PolicyHistorySection from "./sections/PolicyHistorySection";
import AuditLogsSection from "./sections/AuditLogsSection";
import UserMigrationSection from "./sections/UserMigrationSection";

export type DashboardTab =
  | "overview"
  | "trial-policies"
  | "frequency-limits"
  | "student-plans"
  | "aspirant-plans"
  | "expert-plans"
  | "user-migration"
  | "policy-history"
  | "audit-logs";

interface TabDefinition {
  id: DashboardTab;
  label: string;
  badge?: string;
  icon: React.ComponentType<any>;
}

const TABS: TabDefinition[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "trial-policies", label: "Trial Policies", icon: ShieldCheck },
  { id: "frequency-limits", label: "Frequency Limits", icon: SlidersHorizontal },
  { id: "student-plans", label: "Student Plans", icon: GraduationCap },
  { id: "aspirant-plans", label: "Aspirant Plans", icon: Trophy },
  { id: "expert-plans", label: "Expert Plans", icon: Briefcase },
  { id: "user-migration", label: "User Migration & Ops", icon: Users },
  { id: "policy-history", label: "Policy History", icon: History },
  { id: "audit-logs", label: "Audit Logs", icon: FileText },
];

interface AdminSubscriptionDashboardProps {
  onBack?: () => void;
  initialTab?: DashboardTab;
}

export default function AdminSubscriptionDashboard({
  onBack,
  initialTab = "overview",
}: AdminSubscriptionDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);

  const handleNavigateTab = (targetTab: string) => {
    if (targetTab === "plans") {
      setActiveTab("student-plans");
    } else if (targetTab === "expert-permissions") {
      setActiveTab("expert-plans");
    } else {
      setActiveTab(targetTab as DashboardTab);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <Toaster position="top-right" toastOptions={{ duration: 4000 }} />

      {/* Header Banner & Optional Return Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-muted-foreground hover:text-foreground bg-secondary/80 hover:bg-secondary rounded-xl transition-all border border-border cursor-pointer mr-2 shadow-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>More</span>
              </button>
            )}
            <span className="text-[10px] font-black uppercase tracking-widest bg-primary/10 text-primary px-2.5 py-0.5 rounded-full">
              Enterprise Governance
            </span>
            <span className="text-xs text-muted-foreground font-mono">v1.2.1</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight">
            Subscription & Entitlement Administration
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
            Centralized management for Student and Aspirant trial quotas, temporal assessment rate limits, multi-role subscription tiers, and administrative audit trails.
          </p>
        </div>
      </div>

      {/* Navigation Tabs Bar (8 Modules) */}
      <div className="border-b border-border overflow-x-auto no-scrollbar">
        <nav className="flex space-x-1 sm:space-x-2 min-w-max pb-2" aria-label="Tabs">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? "bg-primary text-white shadow-xs"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? "text-white" : "text-muted-foreground"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Section Content */}
      <div className="animate-in fade-in duration-200">
        {activeTab === "overview" && (
          <OverviewSection onNavigateTab={handleNavigateTab} />
        )}
        {activeTab === "trial-policies" && <TrialPolicySection />}
        {activeTab === "frequency-limits" && <FrequencyLimitsSection />}
        {activeTab === "student-plans" && <StudentPlansSection />}
        {activeTab === "aspirant-plans" && <AspirantPlansSection />}
        {activeTab === "expert-plans" && <ExpertPlansSection />}
        {activeTab === "user-migration" && <UserMigrationSection />}
        {activeTab === "policy-history" && <PolicyHistorySection />}
        {activeTab === "audit-logs" && <AuditLogsSection />}
      </div>
    </div>
  );
}
