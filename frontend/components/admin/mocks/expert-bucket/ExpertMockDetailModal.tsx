'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Edit3,
  Calendar,
  Clock,
  Award,
  Shield,
  User,
  BookOpen,
  Layers,
  HelpCircle,
  Eye,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { LiveMock, MockQuestionItem } from '@/types/mock';
import RejectMockModal from './RejectMockModal';
import AdminEditMockModal from './AdminEditMockModal';

interface ExpertMockDetailModalProps {
  mock: LiveMock;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ExpertMockDetailModal({
  mock: initialMock,
  isOpen,
  onClose,
  onSuccess,
}: ExpertMockDetailModalProps) {
  const [activeMock, setActiveMock] = useState<LiveMock>(initialMock);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [approving, setApproving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sub-modals state
  const [isRejectOpen, setIsRejectOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Expanded questions state
  const [expandedQuestions, setExpandedQuestions] = useState<Record<string, boolean>>({});

  // Fetch full mock details including all questions and options
  const fetchFullDetails = useCallback(async () => {
    setLoadingDetails(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/mocks/${initialMock.id}`);
      if (res.ok) {
        const json = await res.json();
        const fullMock = json.data?.mock || json.mock || json.data || json;
        setActiveMock(fullMock);
      }
    } catch (err) {
      console.error('Failed to fetch complete mock details:', err);
    } finally {
      setLoadingDetails(false);
    }
  }, [initialMock.id]);

  useEffect(() => {
    if (isOpen) {
      setActiveMock(initialMock);
      fetchFullDetails();
    }
  }, [isOpen, initialMock, fetchFullDetails]);

  if (!isOpen) return null;

  const questions: MockQuestionItem[] = activeMock.questions || [];
  const hasRejectedQuestions = questions.some(
    (q) => q.question?.status === 'rejected'
  );
  const hasPendingQuestions = questions.some(
    (q) => q.question?.status === 'pending_review' || q.question?.status === 'draft'
  );

  const toggleQuestion = (qId: string) => {
    setExpandedQuestions((prev) => ({
      ...prev,
      [qId]: !prev[qId],
    }));
  };

  const toggleAllQuestions = () => {
    const allExpanded = questions.every(
      (q, idx) => expandedQuestions[q.question?.id || q.id || idx.toString()]
    );
    const nextState: Record<string, boolean> = {};
    questions.forEach((q, idx) => {
      nextState[q.question?.id || q.id || idx.toString()] = !allExpanded;
    });
    setExpandedQuestions(nextState);
  };

  const handleApprove = async () => {
    if (hasRejectedQuestions) {
      setActionError(
        'Cannot approve session: One or more attached questions are rejected. Please edit or request revision.'
      );
      return;
    }

    setApproving(true);
    setActionError(null);

    try {
      const res = await fetch('/api/admin/mocks/approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: activeMock.id, action: 'approve' }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.message || 'Failed to approve mock session.');
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setActionError(err.message || 'Failed to approve session');
    } finally {
      setApproving(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            Rejected
          </span>
        );
      case 'pending_review':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
            Pending Review
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 capitalize">
            {status}
          </span>
        );
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
        <div className="relative w-full max-w-4xl bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-4 flex flex-col max-h-[92vh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between shrink-0 bg-slate-50/80 dark:bg-[#0E1629]">
            <div className="min-w-0 pr-4">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  EXPERT MOCK SUBMISSION
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  #{activeMock.mock_code}
                </span>
                {getStatusBadge(activeMock.status)}
                <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold uppercase bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  {activeMock.session_type === 'quiz' ? 'Quiz Session' : 'Mock Exam'}
                </span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
                {activeMock.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Action Error Banner */}
          {actionError && (
            <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 shrink-0">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Rejection Feedback Banner if Rejected */}
          {activeMock.status === 'rejected' && activeMock.rejection_reason && (
            <div className="mx-6 mt-4 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/60 shrink-0 space-y-1.5">
              <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 text-xs font-bold">
                <AlertTriangle className="w-4 h-4" />
                <span>Rejection Feedback Provided to Expert</span>
                {activeMock.rejection_category && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-rose-200 dark:bg-rose-900/40 font-mono">
                    {activeMock.rejection_category}
                  </span>
                )}
                {activeMock.rejection_priority && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-rose-200 dark:bg-rose-900/40 font-mono">
                    Priority: {activeMock.rejection_priority}
                  </span>
                )}
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300/90 font-medium">
                {activeMock.rejection_reason}
              </p>
              {activeMock.rejection_instruction && (
                <p className="text-xs text-rose-600 dark:text-rose-400 italic">
                  Instructions: {activeMock.rejection_instruction}
                </p>
              )}
            </div>
          )}

          {/* Main Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Top Overview Cards Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Submitting Expert
                </span>
                <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                  <User className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  {activeMock.creator?.name || activeMock.creator?.email || 'Verified Expert'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Duration & Marks
                </span>
                <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  {activeMock.est_duration_mins || Math.round((activeMock.duration_seconds || 3600) / 60)} mins • {activeMock.total_marks || 100} M
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Target & Difficulty
                </span>
                <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                  <Award className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  {activeMock.class_info?.name || 'Class 10'} • {activeMock.difficulty_level || 'Medium'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 rounded-xl text-xs">
                <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">
                  Scheduled Slot
                </span>
                <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                  <Calendar className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                  {activeMock.schedule?.exam_date
                    ? `${activeMock.schedule.exam_date} ${activeMock.schedule.start_time || ''}`
                    : 'Unscheduled / Instant'}
                </span>
              </div>
            </div>

            {/* Description & Rules Bar */}
            <div className="p-4 bg-slate-50/70 dark:bg-[#0E1629]/70 border border-slate-200 dark:border-slate-800/80 rounded-2xl text-xs space-y-3">
              {activeMock.description && (
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                    Description
                  </span>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                    {activeMock.description}
                  </p>
                </div>
              )}

              {/* Security & Access Badges */}
              <div className="flex items-center gap-3 flex-wrap pt-1 border-t border-slate-200 dark:border-slate-800">
                <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                  <Shield className="w-3 h-3 text-blue-500" /> Security:
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${activeMock.rules_and_security?.negative_marking_enabled ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                  Negative Marking: {activeMock.rules_and_security?.negative_marking_enabled ? 'ON' : 'OFF'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${activeMock.rules_and_security?.fullscreen_required ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                  Fullscreen: {activeMock.rules_and_security?.fullscreen_required ? 'Enforced' : 'Optional'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${activeMock.rules_and_security?.tab_switch_detection ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                  Tab-Switch Detection: {activeMock.rules_and_security?.tab_switch_detection ? 'Active' : 'Disabled'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${activeMock.rules_and_security?.auto_submit ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-500'}`}>
                  Auto-Submit: {activeMock.rules_and_security?.auto_submit ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>

            {/* Attached Questions Audit Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-blue-500" />
                    Attached Questions ({questions.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verify statements, answer options, correct keys, and explanations.
                  </p>
                </div>
                {questions.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAllQuestions}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Toggle All
                  </button>
                )}
              </div>

              {/* Question Approval Safety Invariant Alerts */}
              {hasRejectedQuestions ? (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>
                    <strong>Publishing Safety Alert:</strong> This mock contains one or more rejected questions. You cannot approve this mock session until those questions are replaced or resolved.
                  </span>
                </div>
              ) : hasPendingQuestions ? (
                <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-xs text-blue-700 dark:text-blue-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-blue-500" />
                  <span>
                    <strong>Publishing Safety Rule:</strong> Attached questions currently in &apos;pending_review&apos; status will automatically be approved and published with this session.
                  </span>
                </div>
              ) : (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>All attached questions are approved and verified for live assessment.</span>
                </div>
              )}

              {/* Questions List */}
              {loadingDetails ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                  <span className="text-xs font-medium">Loading attached questions and option keys...</span>
                </div>
              ) : questions.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 dark:bg-[#0E1629] rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
                  No questions currently attached to this mock session.
                </div>
              ) : (
                <div className="space-y-3">
                  {questions.map((item, idx) => {
                    const q = item.question;
                    const qKey = q?.id || item.id || idx.toString();
                    const isExpanded = expandedQuestions[qKey] ?? (idx === 0);

                    return (
                      <div
                        key={qKey}
                        className={`rounded-2xl border transition-all duration-150 overflow-hidden ${
                          q?.status === 'rejected'
                            ? 'bg-rose-50/30 dark:bg-rose-950/10 border-rose-300 dark:border-rose-900/50'
                            : 'bg-white dark:bg-[#0E1629] border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {/* Question Summary Header */}
                        <div
                          onClick={() => toggleQuestion(qKey)}
                          className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 select-none"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                                  #{q?.question_code || 'Q'}
                                </span>
                                {q?.status && (
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                      q.status === 'approved'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                        : q.status === 'rejected'
                                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                    }`}
                                  >
                                    {q.status}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                                {q?.statement || 'Question Statement'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              +{item.marks_override ?? q?.marks ?? 1} / -{item.negative_marks_override ?? q?.negative_marks ?? 0}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>

                        {/* Expanded Question Details */}
                        {isExpanded && (
                          <div className="p-4 pt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-3.5 bg-slate-50/40 dark:bg-[#0A101D]/60 text-xs">
                            {/* Statement */}
                            <div className="space-y-1">
                              <span className="text-[10px] uppercase font-bold text-slate-400">
                                Question Statement
                              </span>
                              {q?.statement_html ? (
                                <div
                                  className="prose dark:prose-invert text-xs text-slate-800 dark:text-slate-200"
                                  dangerouslySetInnerHTML={{ __html: q.statement_html }}
                                />
                              ) : (
                                <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                                  {q?.statement}
                                </p>
                              )}
                            </div>

                            {/* Options with Correct Key Highlight */}
                            <div className="space-y-2">
                              <span className="text-[10px] uppercase font-bold text-slate-400">
                                Answer Options & Correct Key
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q?.options && q.options.length > 0 ? (
                                  q.options.map((opt, optIdx) => {
                                    const letter = String.fromCharCode(65 + optIdx);
                                    return (
                                      <div
                                        key={opt.id || optIdx}
                                        className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${
                                          opt.is_correct
                                            ? 'bg-emerald-50/80 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-600/50 text-emerald-900 dark:text-emerald-200 font-medium'
                                            : 'bg-white dark:bg-[#0E1629] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        <span
                                          className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                            opt.is_correct
                                              ? 'bg-emerald-600 text-white'
                                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                          }`}
                                        >
                                          {letter}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                          {opt.option_image_url && (
                                            <img
                                              src={opt.option_image_url}
                                              alt={`Option ${letter}`}
                                              className="max-h-20 rounded-md mb-1 border border-slate-200 dark:border-slate-700 object-contain"
                                            />
                                          )}
                                          <span className="text-xs leading-tight">
                                            {opt.option_text || '(Image Option)'}
                                          </span>
                                        </div>
                                        {opt.is_correct && (
                                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center gap-1 shrink-0">
                                            <Check className="w-3 h-3" /> Correct
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })
                                ) : (
                                  <div className="text-slate-400 text-xs italic">
                                    No options found for this question.
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Explanation */}
                            {q?.explanation && (
                              <div className="p-3 bg-blue-50/50 dark:bg-[#0D1A33] border border-blue-200/80 dark:border-blue-900/40 rounded-xl space-y-1">
                                <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1">
                                  <HelpCircle className="w-3 h-3" /> Explanation / Solution
                                </span>
                                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                                  {q.explanation}
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer Controls */}
          <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0E1629] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            {/* Left: Edit Session Settings */}
            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition flex items-center justify-center gap-2"
            >
              <Edit3 className="w-4 h-4 text-blue-500" />
              <span>Edit Session Parameters</span>
            </button>

            {/* Right: Reject & Approve Buttons */}
            <div className="w-full sm:w-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsRejectOpen(true)}
                className="flex-1 sm:flex-initial px-4 py-2.5 text-xs font-semibold rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition flex items-center justify-center gap-1.5"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>Reject & Request Revision</span>
              </button>

              <button
                type="button"
                onClick={handleApprove}
                disabled={approving || hasRejectedQuestions}
                title={
                  hasRejectedQuestions
                    ? 'Cannot approve: Questions are rejected'
                    : 'Approve mock session and publish to scheduled live queue'
                }
                className="flex-1 sm:flex-initial px-6 py-2.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2"
              >
                {approving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Approving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve & Enable Live</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Reject Mock Modal */}
      {isRejectOpen && (
        <RejectMockModal
          mock={activeMock}
          isOpen={isRejectOpen}
          onClose={() => setIsRejectOpen(false)}
          onSuccess={() => {
            setIsRejectOpen(false);
            onSuccess();
            onClose();
          }}
        />
      )}

      {/* Admin Edit Mock Modal */}
      {isEditOpen && (
        <AdminEditMockModal
          mock={activeMock}
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSuccess={(updated) => {
            if (updated) setActiveMock(updated);
            setIsEditOpen(false);
            fetchFullDetails();
            onSuccess();
          }}
        />
      )}
    </>
  );
}
