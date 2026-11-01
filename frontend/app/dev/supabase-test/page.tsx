"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function SupabaseTestPage() {
  const [initStatus, setInitStatus] = useState<"checking" | "success" | "error">("checking");
  const [sessionStatus, setSessionStatus] = useState<string>("Checking...");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // Defer the execution to prevent calling setState synchronously within the effect
    const timer = setTimeout(() => {
      try {
        const supabase = createClient();
        if (!supabase) {
          throw new Error("createClient returned undefined");
        }
        setInitStatus("success");

        // Verify connection to database API
        Promise.resolve(supabase.from("roles").select("id", { count: "exact", head: true }))
          .then(({ error }: any) => {
            if (error) {
              setSessionStatus("Connection Error");
              setErrorMsg(error.message);
            } else {
              setSessionStatus("Database Successfully Connected");
            }
          })
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            setSessionStatus("Fetch Error");
            setErrorMsg(msg);
          });

      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        setInitStatus("error");
        setErrorMsg(msg);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col justify-center items-center p-6 relative overflow-hidden font-sans">
      {/* Background grid */}
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="test-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#test-grid)" />
        </svg>
      </div>

      <div className="w-full max-w-md relative z-10 bg-slate-800/40 backdrop-blur-md border border-slate-700/60 rounded-3xl p-8 shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-black uppercase tracking-wider text-indigo-400">Supabase Connection Test</h1>
          <p className="text-xs text-slate-400 mt-1 font-light uppercase tracking-widest">Development Verification Only</p>
        </div>

        <div className="space-y-6">
          {/* Client Initialization */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div>
              <p className="text-sm font-bold">Browser Client Init</p>
              <p className="text-[11px] text-slate-500 font-light uppercase tracking-widest">createBrowserClient</p>
            </div>
            <div>
              {initStatus === "checking" && (
                <span className="text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 uppercase tracking-widest animate-pulse">Checking</span>
              )}
              {initStatus === "success" && (
                <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 uppercase tracking-widest">Success</span>
              )}
              {initStatus === "error" && (
                <span className="text-xs px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30 uppercase tracking-widest">Failed</span>
              )}
            </div>
          </div>

          {/* Connection check */}
          <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div>
              <p className="text-sm font-bold">API Connection</p>
              <p className="text-[11px] text-slate-500 font-light uppercase tracking-widest">auth.getSession()</p>
            </div>
            <div>
              {sessionStatus === "Checking..." && (
                <span className="text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 uppercase tracking-widest animate-pulse">Checking</span>
              )}
              {sessionStatus === "Successfully Communicated" && (
                <span className="text-xs px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 uppercase tracking-widest">Online</span>
              )}
              {(sessionStatus === "Connection Error" || sessionStatus === "Fetch Error") && (
                <span className="text-xs px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 font-bold border border-rose-500/30 uppercase tracking-widest">Offline</span>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-900/50 text-rose-300 text-xs font-mono break-all">
              <p className="font-bold mb-1">Details:</p>
              {errorMsg}
            </div>
          )}

          <div className="pt-2">
            <Link
              href="/"
              className="w-full inline-flex justify-center items-center py-3.5 bg-slate-800 hover:bg-slate-700/80 border border-slate-700 rounded-2xl text-xs font-black uppercase tracking-widest transition-all cursor-pointer shadow-md text-center"
            >
              ← Back to Landing Page
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
