'use client';

import React, { useState } from 'react';
import { X, Save, Edit3, Clock, Award, Shield, Calendar, AlertCircle, Loader2 } from 'lucide-react';
import { LiveMock, DifficultyLevel } from '@/types/mock';

interface AdminEditMockModalProps {
  mock: LiveMock;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (updatedMock?: LiveMock) => void;
}

export default function AdminEditMockModal({
  mock,
  isOpen,
  onClose,
  onSuccess,
}: AdminEditMockModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State initialized from mock
  const [title, setTitle] = useState(mock.title || '');
  const [description, setDescription] = useState(mock.description || '');
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>(
    mock.difficulty_level || 'Medium'
  );
  const [durationMins, setDurationMins] = useState<number>(
    mock.est_duration_mins || Math.round((mock.duration_seconds || 3600) / 60) || 60
  );
  const [totalMarks, setTotalMarks] = useState<number>(mock.total_marks || 100);
  const [passingPercentage, setPassingPercentage] = useState<number>(
    mock.passing_percentage || 40
  );
  const [instructions, setInstructions] = useState(mock.instructions || '');

  // Schedule fields
  const [examDate, setExamDate] = useState(mock.schedule?.exam_date || '');
  const [startTime, setStartTime] = useState(mock.schedule?.start_time || '');
  const [endTime, setEndTime] = useState(mock.schedule?.end_time || '');

  // Rules toggles
  const [negativeMarking, setNegativeMarking] = useState(
    mock.rules_and_security?.negative_marking_enabled ?? true
  );
  const [fullscreenRequired, setFullscreenRequired] = useState(
    mock.rules_and_security?.fullscreen_required ?? true
  );
  const [tabSwitchDetection, setTabSwitchDetection] = useState(
    mock.rules_and_security?.tab_switch_detection ?? true
  );
  const [autoSubmit, setAutoSubmit] = useState(
    mock.rules_and_security?.auto_submit ?? true
  );

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Session title is required.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: Record<string, any> = {
        title: title.trim(),
        description: description.trim(),
        difficulty_level: difficultyLevel,
        est_duration_mins: Number(durationMins) || 60,
        duration_seconds: (Number(durationMins) || 60) * 60,
        total_marks: Number(totalMarks) || 100,
        passing_percentage: Number(passingPercentage) || 40,
        instructions: instructions.trim(),
      };

      if (mock.schedule || examDate || startTime) {
        payload.schedule = {
          ...(mock.schedule || {}),
          exam_date: examDate || null,
          start_time: startTime || null,
          end_time: endTime || null,
          duration_mins: Number(durationMins) || 60,
        };
      }

      if (mock.rules_and_security) {
        payload.rules_and_security = {
          ...mock.rules_and_security,
          negative_marking_enabled: negativeMarking,
          fullscreen_required: fullscreenRequired,
          tab_switch_detection: tabSwitchDetection,
          auto_submit: autoSubmit,
        };
      }

      const res = await fetch(`/api/admin/mocks/${mock.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to update mock session.');
      }

      const updated = data.data?.mock || data.mock || { ...mock, ...payload };
      onSuccess(updated);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save session changes.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="px-6 py-4.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-blue-50/50 dark:bg-blue-950/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800/50 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Edit Mock Session Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust session configuration, timings, or parameters prior to approval.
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

        {/* Error Banner */}
        {error && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Edit Form */}
        <form onSubmit={handleSave} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Session Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          {/* Assessment Parameters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" /> Duration (mins)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                value={durationMins}
                onChange={(e) => setDurationMins(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                <Award className="w-3 h-3 text-slate-400" /> Total Marks
              </label>
              <input
                type="number"
                min={1}
                value={totalMarks}
                onChange={(e) => setTotalMarks(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pass %
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={passingPercentage}
                onChange={(e) => setPassingPercentage(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                value={difficultyLevel}
                onChange={(e) => setDifficultyLevel(e.target.value as DifficultyLevel)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>
          </div>

          {/* Schedule Settings */}
          <div className="p-3.5 bg-slate-50/70 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-500" /> Schedule Settings
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-[#070B16] border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-[#070B16] border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-500 dark:text-slate-400 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white dark:bg-[#070B16] border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Exam Rules & Anti-Cheat */}
          <div className="p-3.5 bg-slate-50/70 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-indigo-500" /> Assessment Rules & Integrity
            </span>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                />
                Negative Marking
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={fullscreenRequired}
                  onChange={(e) => setFullscreenRequired(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                />
                Fullscreen Required
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={tabSwitchDetection}
                  onChange={(e) => setTabSwitchDetection(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                />
                Tab-Switch Detection
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoSubmit}
                  onChange={(e) => setAutoSubmit(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
                />
                Auto-Submit on Timeout
              </label>
            </div>
          </div>

          {/* Instructions */}
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
              Instructions for Candidates
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Instructions displayed to candidates before starting the session..."
              className="w-full px-3.5 py-2 bg-slate-50 dark:bg-[#070B16] border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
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
              disabled={loading || !title.trim()}
              className="px-5 py-2 text-xs font-bold rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white shadow-lg shadow-blue-600/20 transition flex items-center gap-1.5"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
