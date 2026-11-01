'use client';

import React, { useState } from 'react';
import { Check, X, AlertTriangle, FileText, HelpCircle, Calendar, User } from 'lucide-react';
import { LiveMock } from '@/types/mock';

interface ApprovalReviewModalProps {
  mock: LiveMock;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ApprovalReviewModal({ mock, isOpen, onClose, onSuccess }: ApprovalReviewModalProps) {
  const [mode, setMode] = useState<'view' | 'reject'>('view');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Rejection Form State
  const [rejectionForm, setRejectionForm] = useState({
    reason: '',
    instruction: '',
    priority: 'Medium',
    category: 'Question Quality',
    notes: '',
  });

  if (!isOpen) return null;

  const handleApprove = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/mocks/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: mock.id, action: 'approve' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve mock.');
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Approval failed');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionForm.reason.trim()) {
      setError('Rejection reason is required.');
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
          feedback: rejectionForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reject mock.');
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Rejection failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl space-y-0 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Expert Mock Review
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">{mock.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-6">
          {mode === 'view' ? (
            <div className="space-y-6">
              {/* Info Badges */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Mock Code</span>
                  <span className="font-semibold text-slate-900 dark:text-white">#{mock.mock_code}</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Questions</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{mock.questions?.length || 0} Questions</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Duration</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{mock.est_duration_mins || 60} Mins</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Total Marks</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{mock.total_marks || 100} Marks</span>
                </div>
              </div>

              {/* Creator & Target Info */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/30 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5"><User className="w-4 h-4 text-blue-500" /> Creator:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{mock.creator?.email || 'Expert'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5"><Calendar className="w-4 h-4 text-indigo-500" /> Scheduled Start:</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {mock.schedule?.exam_date ? `${mock.schedule.exam_date} ${mock.schedule.start_time || ''}` : 'Not Scheduled'}
                  </span>
                </div>
              </div>

              {/* Attached Questions Preview */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Attached Questions Preview</h3>
                <div className="max-h-48 overflow-y-auto space-y-2 border border-slate-100 dark:border-slate-800 rounded-xl p-2">
                  {mock.questions && mock.questions.length > 0 ? (
                    mock.questions.map((mq, idx) => (
                      <div key={mq.id || idx} className="p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg text-xs flex items-center justify-between">
                        <span className="font-semibold text-blue-600 dark:text-blue-400 mr-2">Q{idx + 1}.</span>
                        <span className="text-slate-700 dark:text-slate-300 truncate flex-1">{mq.question?.statement || 'Question Item'}</span>
                        <span className="text-[10px] bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded font-mono ml-2">
                          {mq.question?.marks || 1} M
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-400 p-4 text-center">No questions attached to this mock.</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* Rejection Form View */
            <form onSubmit={handleReject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Rejection Reason <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={rejectionForm.reason}
                  onChange={e => setRejectionForm({ ...rejectionForm, reason: e.target.value })}
                  placeholder="e.g. Question 7 contains incorrect answer key options."
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Category</label>
                  <select
                    value={rejectionForm.category}
                    onChange={e => setRejectionForm({ ...rejectionForm, category: e.target.value })}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <option value="Question Quality">Question Quality</option>
                    <option value="Incorrect Answer Key">Incorrect Answer Key</option>
                    <option value="Formatting & Typos">Formatting & Typos</option>
                    <option value="Schedule Conflict">Schedule Conflict</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Priority</label>
                  <select
                    value={rejectionForm.priority}
                    onChange={e => setRejectionForm({ ...rejectionForm, priority: e.target.value })}
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Instructions for Revision
                </label>
                <textarea
                  rows={3}
                  value={rejectionForm.instruction}
                  onChange={e => setRejectionForm({ ...rejectionForm, instruction: e.target.value })}
                  placeholder="Provide explicit guidance for the Expert on what needs fixing..."
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('view')}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  Back to Review
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-red-500/25 disabled:opacity-50"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Modal Footer (Approve / Reject Action buttons) */}
        {mode === 'view' && (
          <div className="p-6 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              onClick={() => setMode('reject')}
              className="px-4 py-2.5 text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-xl transition flex items-center gap-1.5"
            >
              <AlertTriangle className="w-4 h-4" /> Reject Mock
            </button>
            <button
              onClick={handleApprove}
              disabled={loading}
              className="px-6 py-2.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition shadow-lg shadow-emerald-500/25 flex items-center gap-1.5 disabled:opacity-50"
            >
              <Check className="w-4 h-4" /> Approve & Enable Live
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
