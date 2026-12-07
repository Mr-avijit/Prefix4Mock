"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Settings,
  Server,
  ShieldCheck,
  Database,
  Sliders,
  Wallet,
  CreditCard,
  Compass,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

interface HealthProbeState {
  loading: boolean;
  supabaseOk: boolean | null;
  partnerSchemaReady: boolean | null;
  policyVersion: number | null;
  checkedAt: string | null;
}

export default function AdminSystemSettingsClient() {
  const [probe, setProbe] = useState<HealthProbeState>({
    loading: true,
    supabaseOk: null,
    partnerSchemaReady: null,
    policyVersion: null,
    checkedAt: null,
  });

  const runProbe = async () => {
    setProbe((prev) => ({ ...prev, loading: true }));
    try {
      const [healthRes, partnerRes, policyRes] = await Promise.allSettled([
        fetch("/api/health/supabase"),
        fetch("/api/admin/partners/schema-status"),
        fetch("/api/admin/wallet/policy"),
      ]);

      let supabaseOk: boolean | null = null;
      if (healthRes.status === "fulfilled" && healthRes.value.ok) {
        const hJson = await healthRes.value.json().catch(() => null);
        supabaseOk = Boolean(hJson?.success ?? hJson?.ok ?? true);
      } else if (healthRes.status === "fulfilled") {
        supabaseOk = false;
      }

      let partnerSchemaReady: boolean | null = null;
      if (partnerRes.status === "fulfilled") {
        const pJson = await partnerRes.value.json().catch(() => null);
        partnerSchemaReady = Boolean(pJson?.data?.compatible ?? pJson?.compatible ?? false);
      }

      let policyVersion: number | null = null;
      if (policyRes.status === "fulfilled" && policyRes.value.ok) {
        const wJson = await policyRes.value.json().catch(() => null);
        const ver = wJson?.data?.version ?? wJson?.version;
        if (typeof ver === "number") policyVersion = ver;
      }

      setProbe({
        loading: false,
        supabaseOk,
        partnerSchemaReady,
        policyVersion,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch {
      setProbe({
        loading: false,
        supabaseOk: false,
        partnerSchemaReady: null,
        policyVersion: null,
        checkedAt: new Date().toLocaleTimeString(),
      });
    }
  };

  useEffect(() => {
    void runProbe();
  }, []);

  const configModules = [
    {
      title: "Driver Registry Control",
      description: "Inspect active storage, queue, payment, and AI engine driver bindings.",
      href: "/admin/drivers",
      icon: Sliders,
    },
    {
      title: "Wallet & Financial Policies",
      description: "Review contributor reward caps, hold windows, and single-adjustment limits.",
      href: "/admin/wallet",
      icon: Wallet,
    },
    {
      title: "Subscription & Trial Policies",
      description: "Govern student/aspirant trial quotas, frequency limits, and pricing tiers.",
      href: "/admin/more?tab=subscriptions",
      icon: CreditCard,
    },
    {
      title: "Financial Controls & Ledger",
      description: "Audit payment attributions, append-only ledger events, and refund reversals.",
      href: "/admin/more?tab=financial-controls",
      icon: ShieldCheck,
    },
    {
      title: "More Admin Modules",
      description: "Open the complete administrative workspace directory.",
      href: "/admin/more",
      icon: Compass,
    },
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">
            <Settings className="w-4 h-4" />
            <span>Platform Administration</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            System Settings &amp; Infrastructure Readiness
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Live environment telemetry and centralized navigation to governed driver, financial, and subscription controls.
          </p>
        </div>
        <button
          type="button"
          onClick={runProbe}
          disabled={probe.loading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${probe.loading ? "animate-spin" : ""}`} />
          <span>Refresh Diagnostics</span>
        </button>
      </div>

      {/* Live Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Auth &amp; Supabase Link</span>
            <Server className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="flex items-center gap-2 text-sm font-bold">
            {probe.loading ? (
              <span className="text-slate-400">Checking...</span>
            ) : probe.supabaseOk ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Connected</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span className="text-amber-600 dark:text-amber-400">Unavailable / Degraded</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            {probe.checkedAt ? `Last verified at ${probe.checkedAt}` : "Probing service endpoint"}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Partner Schema Status</span>
            <Database className="w-4 h-4 text-purple-500" />
          </div>
          <div className="flex items-center gap-2 text-sm font-bold">
            {probe.loading ? (
              <span className="text-slate-400">Checking...</span>
            ) : probe.partnerSchemaReady ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Schema Compatible</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span className="text-amber-600 dark:text-amber-400">Pending / Unverified</span>
              </>
            )}
          </div>
          <p className="text-[11px] text-slate-400">Authoritative PostgreSQL schema probe</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-bold uppercase tracking-wider">Wallet Policy Version</span>
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {probe.loading
              ? "Checking..."
              : probe.policyVersion !== null
                ? `Active Policy v${probe.policyVersion}`
                : "Unavailable"}
          </div>
          <p className="text-[11px] text-slate-400">Backed by public.system_settings</p>
        </div>
      </div>

      {/* Governed Sub-Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {configModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/60 shadow-sm transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{mod.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {mod.description}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                <span>Open Module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
