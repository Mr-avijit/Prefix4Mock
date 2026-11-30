"use client";

import React, { useState, useEffect } from "react";
import { Inbox, Layers, CheckCircle2, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBulkQueueStats } from "@/lib/actions/users";

interface BulkQueueModalProps {
  onClose: () => void;
}

export default function BulkQueueModal({ onClose }: BulkQueueModalProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [jobs, setJobs] = useState<any[]>([]);

  const fetchQueue = async () => {
    setIsLoading(true);
    try {
      const res = await getBulkQueueStats();
      if (res.success && res.jobs) {
        setJobs(res.jobs);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  return (
    <div className="flex flex-col h-full select-none min-h-[240px]">
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-10 space-y-3">
          <RefreshCw className="w-6 h-6 text-blue-500 dark:text-blue-400 animate-spin" />
          <p className="text-xs text-slate-500 dark:text-slate-400">Loading queue status...</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-6 text-center my-auto">
          {/* Centered Graphic Icon for clean empty state */}
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-[#131c31] border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-3 shadow-inner">
            <Layers className="w-7 h-7 text-blue-500 dark:text-blue-400" />
          </div>

          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            No Bulk Operations Active
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[300px] leading-relaxed">
            The bulk operational queue is idle. There are no running user import batches, synchronization pipelines, or pending background migrations.
          </p>
        </div>
      ) : (
        <div className="space-y-3 py-2">
          {jobs.map((job) => (
            <div
              key={job.id}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#10192e] border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">{job.name}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20 dark:border-blue-500/30 capitalize">
                  {job.status}
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-blue-500 h-full rounded-full transition-all"
                  style={{ width: `${job.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Processed {job.processed} of {job.total}
                </span>
                <span>{job.progress}%</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-6 w-full mt-auto flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
        <button
          onClick={fetchQueue}
          disabled={isLoading}
          className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
          <span>Refresh Queue</span>
        </button>
        <Button
          onClick={onClose}
          className="bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer px-5 text-xs rounded-xl"
        >
          Close
        </Button>
      </div>
    </div>
  );
}
