"use client";

import React, { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/shared/AuthProvider";
import { Cpu, HardDrive, Zap, RotateCw, Mail, CreditCard, ShieldAlert, CheckCircle2, Sparkles } from "lucide-react";

interface DriverConfig {
  key: string;
  name: string;
  description: string;
  active: string;
  future: string[];
  options: string[];
  icon: React.ComponentType<{ className?: string }>;
  colorTheme: string;
}

const DEFAULT_DRIVERS: DriverConfig[] = [
  {
    key: "storage_driver",
    name: "Storage Provider",
    description: "Orchestrates static assets, e-books, user avatars, and mock question attachments.",
    active: "local",
    options: ["local", "aws_s3", "cloudflare_r2"],
    future: ["aws_s3", "cloudflare_r2", "gcs"],
    icon: HardDrive,
    colorTheme: "text-orange-500 bg-orange-500/10 border-orange-500/20",
  },
  {
    key: "cache_driver",
    name: "Cache Manager",
    description: "Caches database search lookups, taxonomy nodes, and active leaderboard snapshots.",
    active: "database",
    options: ["database", "redis"],
    future: ["redis", "memcached"],
    icon: Zap,
    colorTheme: "text-red-500 bg-red-500/10 border-red-500/20",
  },
  {
    key: "queue_driver",
    name: "Queue Broker",
    description: "Handles asynchronous notifications delivery, test session triggers, and email alerts.",
    active: "database",
    options: ["database", "redis_bullmq"],
    future: ["redis_bullmq", "rabbitmq", "sqs"],
    icon: RotateCw,
    colorTheme: "text-cyan-500 bg-cyan-500/10 border-cyan-500/20",
  },
  {
    key: "notification_driver",
    name: "Notification Gateway",
    description: "Sends automated OTP verification codes, test reports, and system announcements.",
    active: "email_smtp",
    options: ["email_smtp", "twilio_sms"],
    future: ["twilio_sms", "firebase_push", "sendgrid"],
    icon: Mail,
    colorTheme: "text-amber-500 bg-amber-500/10 border-amber-500/20",
  },
  {
    key: "payment_driver",
    name: "Payment Gateway",
    description: "Processes user premium subscriptions, billing checkouts, and promotional coupon usages.",
    active: "razorpay",
    options: ["razorpay", "stripe"],
    future: ["stripe", "cashfree", "paypal"],
    icon: CreditCard,
    colorTheme: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20",
  },
  {
    key: "ai_driver",
    name: "AI Orchestrator",
    description: "Drives automatic question moderation, explanation audits, and translation checks.",
    active: "gemini",
    options: ["gemini", "openai", "claude"],
    future: ["openai", "claude", "azure_openai"],
    icon: Cpu,
    colorTheme: "text-purple-500 bg-purple-500/10 border-purple-500/20",
  },
];

export default function DriverManagementClient() {
  const supabase = createClient();
  const { user: currentAuthUser } = useAuth();
  const [drivers, setDrivers] = useState<DriverConfig[]>(DEFAULT_DRIVERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchDriverSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: dbError } = await supabase
        .from("system_settings")
        .select("*");

      if (dbError) throw dbError;

      // Map DB configurations to local state
      if (data && data.length > 0) {
        const updated = DEFAULT_DRIVERS.map((def) => {
          const matched = data.find((row) => row.key === def.key);
          if (matched && matched.value && typeof matched.value === "object" && "active" in matched.value) {
            return {
              ...def,
              active: String((matched.value as any).active),
            };
          }
          return def;
        });
        setDrivers(updated);
      }
    } catch (err: any) {
      console.error("Error loading system settings:", err);
      setError(err.message || "Failed to load system settings. Displaying local defaults.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDriverSettings();
  }, []);

  const handleUpdateDriver = async (key: string, newActive: string) => {
    setError(null);
    setSuccess(null);

    try {
      const matched = drivers.find((d) => d.key === key);
      if (!matched) return;

      const payload = {
        key: key,
        value: { active: newActive, future: matched.future },
        is_public: false,
        updated_by: currentAuthUser?.id || null,
        updated_at: new Date().toISOString(),
      };

      const { error: upsertError } = await supabase
        .from("system_settings")
        .upsert([payload], { onConflict: "key" });

      if (upsertError) throw upsertError;

      // Update state locally
      setDrivers((prev) =>
        prev.map((d) => (d.key === key ? { ...d, active: newActive } : d))
      );

      setSuccess(`Active driver for ${matched.name} updated to "${newActive}" in database successfully!`);
    } catch (err: any) {
      console.error("Error saving driver configuration:", err);
      setError(err.message || "Failed to update driver configuration.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 text-emerald-500 rounded-xl">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
                Enterprise Driver Registry
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Manage active infrastructure adapters and preview upgrade registry paths.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-450 rounded-xl text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-450 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{success}</span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading system settings...</div>
      ) : (
        /* Drivers Registry Cards Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {drivers.map((driver) => {
            const Icon = driver.icon;

            return (
              <div
                key={driver.key}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 rounded-lg border ${driver.colorTheme}`}>
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {driver.name}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      Sync DB
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
                    {driver.description}
                  </p>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800/60 text-xs">
                  {/* Select active driver */}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Active Driver</span>
                    <select
                      value={driver.active}
                      onChange={(e) => handleUpdateDriver(driver.key, e.target.value)}
                      className="px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-850 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 font-semibold text-slate-800 dark:text-slate-200"
                    >
                      {driver.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Future drivers display */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">
                      Cloud Upgrade Paths
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {driver.future.map((fut) => {
                        const isCurrentActive = fut === driver.active;
                        return (
                          <span
                            key={fut}
                            className={`px-2 py-0.5 rounded text-[9px] font-bold border uppercase ${
                              isCurrentActive
                                ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/25"
                                : "bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-850"
                            }`}
                          >
                            {fut}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
