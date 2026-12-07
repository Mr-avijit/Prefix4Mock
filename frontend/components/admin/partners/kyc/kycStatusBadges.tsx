import React from "react";
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  XCircle,
  Building2,
  Smartphone,
} from "lucide-react";

export interface StatusStyleConfig {
  label: string;
  className: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const KYC_STATUS_STYLES: Record<string, StatusStyleConfig> = {
  unverified: {
    label: "Unverified",
    className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    Icon: Clock,
  },
  pending_review: {
    label: "Pending Review",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    Icon: Clock,
  },
  verified: {
    label: "Verified",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    Icon: CheckCircle2,
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    Icon: XCircle,
  },
};

const BANK_STATUS_STYLES: Record<string, StatusStyleConfig> = {
  unverified: {
    label: "Unverified",
    className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    Icon: Clock,
  },
  pending: {
    label: "Pending",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    Icon: Clock,
  },
  verified: {
    label: "Verified",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    Icon: CheckCircle2,
  },
  failed: {
    label: "Failed",
    className: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    Icon: AlertCircle,
  },
};

export function KycStatusBadge({ status }: { status: string }) {
  const cfg = KYC_STATUS_STYLES[status] ?? {
    label: status,
    className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    Icon: Clock,
  };
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cfg.className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function BankStatusBadge({ status }: { status: string }) {
  const cfg = BANK_STATUS_STYLES[status] ?? {
    label: status,
    className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
    Icon: Clock,
  };
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cfg.className}`}
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function MethodBadge({ method }: { method: string }) {
  if (method === "upi") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 whitespace-nowrap">
        <Smartphone className="w-3 h-3 shrink-0" />
        <span>UPI</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 whitespace-nowrap">
      <Building2 className="w-3 h-3 shrink-0" />
      <span>Bank Transfer</span>
    </span>
  );
}

export function formatKycTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
