'use client';

import React, { useState } from 'react';
import { X, AlertTriangle, AlertCircle, FileText, Tag, Flag, Loader2 } from 'lucide-react';
import { LiveMock } from '@/types/mock';

interface RejectMockModalProps {
  mock: LiveMock;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function RejectMockModal({
  mock,
  isOpen,
  onClose,
  onSuccess,
}: RejectMockModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    reason: '',
    category: 'Question Quality',
    priority: 'Medium',
    instruction: '',
    notes: '',
  });

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.reason.trim()) {
      setError('A specific rejection reason is mandatory.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/admin/mocks/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: mock.id,
          action: 'reject',
          feedback: {
            reason: form.reason.trim(),
            category: form.category,
            priority: form.priority,
            instruction: form.instruction.trim(),
            notes: form.notes.trim(),
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to reject mock session.');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Rejection failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-8">
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-rose-50/50 dark:bg-rose-950/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-800/50 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Reject Expert Mock Session
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Provide structured feedback to return this session to the Expert for revision.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Session Brief */}
        <div className="mx-6 mt-4 p-3 bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl text-xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
              Session under review
            </span>
            <span className="font-semibold text-slate-900 dark:text-white truncate block">
              {mock.title}
            </span>
          </div>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
            #{mock.mock_code}
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Rejection Reason (Mandatory) */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Rejection Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              required
              rows={2}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Questions 3 & 4 have ambiguous phrasing, and incorrect answer keys are marked."
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          {/* Category & Priority Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-slate-400" />
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              >
                <option value="Question Quality">Question Quality</option>
                <option value="Incorrect Answer Key">Incorrect Answer Key</option>
                <option value="Formatting & Typos">Formatting & Typos</option>
                <option value="Schedule Conflict">Schedule Conflict</option>
                <option value="Syllabus / Scope Mismatch">Syllabus / Scope Mismatch</option>
                <option value="Incomplete Content">Incomplete Content</option>
                <option value="General">General / Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-slate-400" />
                Revision Priority
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
              >
                <option value="Low">Low — Minor adjustments</option>
                <option value="Medium">Medium — Standard revision</option>
                <option value="High">High — Critical fixes required</option>
                <option value="Critical">Critical — Immediate attention</option>
              </select>
            </div>
          </div>

          {/* Actionable Instructions */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              Instructions for Expert Revision
            </label>
            <textarea
              rows={3}
              value={form.instruction}
              onChange={(e) => setForm({ ...form, instruction: e.target.value })}
              placeholder="Actionable steps the Expert should take before resubmitting (e.g. 'Replace question 3 with another physics numerical and fix explanation formatting')."
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          {/* Optional Internal Admin Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Internal Admin Notes <span className="text-slate-400 font-normal">(Optional, visible only to admins)</span>
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. Flagged by moderation team for review on next submission"
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !form.reason.trim()}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white shadow-lg shadow-rose-600/20 transition flex items-center gap-1.5"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Rejecting...</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Confirm Rejection</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
