"use client";

import React from "react";
import Link from "next/link";
import {
  BookOpen,
  ShieldCheck,
  Award,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Wallet,
  ArrowRight,
  FileCheck,
  Scale,
  Sparkles,
  HelpCircle,
} from "lucide-react";
import { ExpertStudioAnalytics } from "@/lib/services/library.service";

interface ExpertContributorGuidelinesTabProps {
  analytics?: ExpertStudioAnalytics | null;
}

export default function ExpertContributorGuidelinesTab({
  analytics,
}: ExpertContributorGuidelinesTabProps) {
  const fixedRewardInr = ((analytics?.quota.fixed_reward_per_premium_paise || 5000) / 100).toFixed(0);
  const freeQuotaTarget = analytics?.quota.free_quota_target || 3;
  const holdDays = analytics?.quota.reward_hold_period_days || 14;
  const maxEarningsInr = ((analytics?.quota.max_earnings_paise || 100000) / 100).toFixed(0);

  return (
    <div className="space-y-8 max-w-4xl mx-auto py-2">
      {/* Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-purple-900 text-white shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-sm text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>Prefix4Mock Contributor Framework</span>
            </div>
            <h2 className="text-xl font-bold">Expert Library Standards & Contributor Incentive Guidelines</h2>
            <p className="text-xs text-indigo-200 leading-relaxed max-w-2xl">
              Our mission is to provide world-class, rigorous, and syllabus-aligned educational resources to school students and competitive aspirants. Read these editorial standards to ensure rapid approval and maximize your contributor rewards.
            </p>
          </div>
          <Link
            href="/expert/wallet"
            className="hidden sm:flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-indigo-950 font-bold text-xs hover:bg-indigo-50 shadow-md transition shrink-0 active:scale-95"
          >
            <Wallet className="w-4 h-4 text-indigo-600" />
            <span>Open Wallet</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* 4 Pillars Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Pillar 1: Content Quality */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                1. Educational Quality & Formatting
              </h3>
              <p className="text-xs text-slate-500">Clarity, rigor & pedagogical structure</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 pl-4 list-disc">
            <li>
              <strong>Structured Headings:</strong> Organize documents with logical sections (Overview, Key Concepts, Formulas, Worked Examples, Practice Problems).
            </li>
            <li>
              <strong>High-Resolution Scans / Vector Graphics:</strong> Diagrams and mathematical graphs must be sharp and legible without pixelation.
            </li>
            <li>
              <strong>Complete Answer Keys:</strong> Worksheets and PYQ solutions must include comprehensive step-by-step explanations, not merely final answer letters.
            </li>
            <li>
              <strong>Recommended Format:</strong> PDF is preferred for universal desktop/mobile reading. Ensure clean typography and standard margins.
            </li>
          </ul>
        </div>

        {/* Pillar 2: Copyright & Originality */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                2. Originality & Copyright Safety
              </h3>
              <p className="text-xs text-slate-500">Zero tolerance for academic infringement</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 pl-4 list-disc">
            <li>
              <strong>Author Authorship:</strong> All notes, mock tests, and explanations must be your original work or compiled with proper academic attribution.
            </li>
            <li>
              <strong>No Watermarks:</strong> Content containing watermarks, branding, or logos from competitor institutions or publishing houses will be rejected.
            </li>
            <li>
              <strong>Open Access PYQs:</strong> Past year exam questions are public domain, but your solutions and conceptual tips must be originally written.
            </li>
            <li>
              <strong>Strict Enforcement:</strong> Submitting plagiarized materials results in immediate revocation of expert contributor privileges.
            </li>
          </ul>
        </div>

        {/* Pillar 3: Free Quotas & Contributor Rewards */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                3. Contributor Quotas & Rewards
              </h3>
              <p className="text-xs text-slate-500">Fair compensation & community balance</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 pl-4 list-disc">
            <li>
              <strong>Monthly Free Quota:</strong> Contributing at least <strong>{freeQuotaTarget} Free community resources</strong> each month is required to activate Premium reward eligibility.
            </li>
            <li>
              <strong>Fixed Cash Reward:</strong> Approved Premium resources earn <strong>₹{fixedRewardInr}</strong> credited directly to your Expert Unified Wallet upon Admin approval.
            </li>
            <li>
              <strong>Reward Caps:</strong> You can earn up to ₹{maxEarningsInr} per calendar month across all published resources.
            </li>
            <li>
              <strong>MathGuard Integrity:</strong> All calculations are tracked via immutable ledger transactions with zero floating-point discrepancies.
            </li>
          </ul>
        </div>

        {/* Pillar 4: Quality Hold & Payouts */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                4. Quality Hold & Wallet Payouts
              </h3>
              <p className="text-xs text-slate-500">Ensuring sustained content excellence</p>
            </div>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-2 pl-4 list-disc">
            <li>
              <strong>14-Day Hold Period:</strong> Reward credits are initially deposited into <strong>Pending Balance (Quality Hold)</strong> for {holdDays} days.
            </li>
            <li>
              <strong>Automatic Release:</strong> Once the quality hold expires without student copyright or errata disputes, funds automatically transfer to <strong>Available Balance</strong>.
            </li>
            <li>
              <strong>Direct Withdrawal:</strong> Available balances can be withdrawn directly to your verified bank account or UPI handle via the Wallet portal.
            </li>
            <li>
              <strong>Audit Trail:</strong> Every transaction maintains an idempotency key, audit log, and cryptographically verified reference.
            </li>
          </ul>
        </div>
      </div>

      {/* Moderation Workflow Visualizer */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Resource Moderation Lifecycle
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Step 1</span>
            <p className="text-xs font-bold text-slate-900 dark:text-white">Draft Saved</p>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Work privately on metadata and uploads before sending to review.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Step 2</span>
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">In Review</p>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 leading-relaxed">
              Admin editorial team audits accuracy, layout, and originality.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Step 3A</span>
            <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">Approved & Live</p>
            <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 leading-relaxed">
              Resource published to library. Contributor reward credited!
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">Step 3B</span>
            <p className="text-xs font-bold text-red-900 dark:text-red-200">Revision Required</p>
            <p className="text-[11px] text-red-700/80 dark:text-red-300/80 leading-relaxed">
              Detailed feedback provided. Edit and resubmit with 1 click.
            </p>
          </div>
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Frequently Asked Questions
        </h3>
        <div className="space-y-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Can I delete a resource after it has been approved and published?
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              No. Once a resource is approved and published, learners may have bookmarked or downloaded it. Published resources cannot be deleted directly by experts. If a correction is needed, you can upload a revised version in the edit modal, or contact an administrator to unpublish.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Why is the Premium access toggle disabled on my account?
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              If your school or organization has configured Mode A (Free Content Only), you are authorized to publish community resources. Contact your institution administrator if your role should include Premium contributor rewards.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              How soon are submitted resources reviewed?
            </p>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Our moderation team reviews submissions within 24 to 48 hours. You will see real-time status updates right here in your Review tab.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
