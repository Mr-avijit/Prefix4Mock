'use me';
'use client';

import React, { useState } from 'react';
import { 
  X, Calendar, Clock, Upload, ArrowRight, ArrowLeft, Check, 
  ShieldCheck, AlertCircle, FileText, ImageIcon, Layers, Sparkles, CheckCircle2
} from 'lucide-react';

interface ScheduleMockWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  mockData: {
    title: string;
    language: string;
    target_role: string;
    difficulty_level: string;
    total_marks: number;
    negative_marks: number;
    question_ids: string[];
    questionsCount: number;
  };
  role: 'admin' | 'expert';
  onSuccess: (response: any) => void;
}

export default function ScheduleMockWizardModal({
  isOpen,
  onClose,
  mockData,
  role,
  onSuccess,
}: ScheduleMockWizardModalProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState(mockData.title || 'Automated Test Live Mock');
  const [description, setDescription] = useState('National level live mock examination.');
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  
  const [examDate, setExamDate] = useState('2026-09-10');
  const [startTime, setStartTime] = useState('10:00');
  const [durationMins, setDurationMins] = useState(60);
  const [graceTimeMins, setGraceTimeMins] = useState(10);

  const [targetAudience, setTargetAudience] = useState(mockData.target_role || 'student');
  const [visibility, setVisibility] = useState('public');
  const [fullscreenRequired, setFullscreenRequired] = useState(true);
  const [tabSwitchDetection, setTabSwitchDetection] = useState(true);

  if (!isOpen) return null;

  // Banner Upload Handler
  const handleBannerUpload = async (file: File) => {
    const uploadData = new FormData();
    uploadData.append('file', file);

    try {
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        body: uploadData,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        setBannerUrl(data.url);
      } else {
        alert('Banner upload failed: ' + (data.error || 'Server error'));
      }
    } catch (err) {
      console.error(err);
      alert('Error uploading banner file.');
    }
  };

  // Submit Handler
  const handleSubmitMockSession = async () => {
    setLoading(true);
    setError(null);

    try {
      // Determine Status Based on Role
      // ADMIN -> approved/scheduled, EXPERT -> pending_review
      const assignedStatus = role === 'admin' ? 'approved' : 'pending_review';

      const payload = {
        session_type: (mockData as any).session_type || 'mock',
        title,
        description,
        banner_url: bannerUrl,
        language: mockData.language,
        target_role: targetAudience,
        difficulty_level: mockData.difficulty_level,
        total_marks: mockData.total_marks,
        negative_marks: mockData.negative_marks,
        question_ids: mockData.question_ids,
        est_duration_mins: durationMins,
        status: assignedStatus,
        class_id: (mockData as any).class_id || null,
        subject_id: (mockData as any).subject_id || null,
        exam_id: (mockData as any).exam_id || null,
        exam_category_id: (mockData as any).category_id || (mockData as any).exam_category_id || null,
        schedule: {
          exam_date: examDate,
          start_time: startTime,
          duration_mins: durationMins,
          grace_time_mins: graceTimeMins,
        },
      };

      const isEdit = Boolean((mockData as any).id);
      const endpoint = isEdit
        ? role === 'admin'
          ? `/api/admin/mocks/${(mockData as any).id}`
          : `/api/expert/mocks/${(mockData as any).id}`
        : role === 'admin'
        ? '/api/admin/mocks'
        : '/api/expert/mocks';
      const method = isEdit ? 'PUT' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();
      if (!res.ok) throw new Error(resData.error || (isEdit ? 'Failed to update Mock Session' : 'Failed to create Mock Session'));

      onSuccess(resData);
    } catch (err: any) {
      setError(err.message || 'Failed to submit Mock Session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-[#0f172a] border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-[#0b132b]/60">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" /> CREATE MOCK SESSION
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Complete the session configuration and schedule timeline ({mockData.questionsCount} questions attached)
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Progress Bar */}
        <div className="grid grid-cols-4 border-b border-slate-800 text-[11px] font-bold text-center bg-[#070d19]">
          {[
            { step: 1, label: '1. Basic Info' },
            { step: 2, label: '2. Schedule' },
            { step: 3, label: '3. Audience' },
            { step: 4, label: '4. Review' },
          ].map(s => (
            <div
              key={s.step}
              className={`py-3 transition border-r last:border-r-0 border-slate-800 ${
                currentStep === s.step
                  ? 'bg-blue-600/20 text-blue-400 border-b-2 border-b-blue-500'
                  : currentStep > s.step
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-950/40 border border-red-800 rounded-xl text-xs text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" /> {error}
          </div>
        )}

        {/* Step Contents */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* STEP 1: BASIC INFORMATION */}
          {currentStep === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  MOCK SESSION TITLE
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. WBP Constable National Mock Exam 2026"
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  DESCRIPTION
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Enter comprehensive instructions and description..."
                  className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  MOCK SESSION BANNER
                </label>
                <div className="p-4 bg-[#1b2438] border-2 border-dashed border-slate-700/60 rounded-xl text-center space-y-2">
                  {bannerUrl ? (
                    <div className="relative group max-h-36 overflow-hidden rounded-lg">
                      <img src={bannerUrl} alt="Banner" className="w-full object-cover max-h-36" />
                      <button
                        onClick={() => setBannerUrl(null)}
                        className="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer block space-y-1">
                      <Upload className="w-6 h-6 text-blue-400 mx-auto" />
                      <span className="text-xs text-slate-300 font-medium block">Click or Drag Banner Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={e => e.target.files?.[0] && handleBannerUpload(e.target.files[0])}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SCHEDULE & DURATION */}
          {currentStep === 2 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    EXAM DATE
                  </label>
                  <input
                    type="date"
                    value={examDate}
                    onChange={e => setExamDate(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    START TIME
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={e => setStartTime(e.target.value)}
                    className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    EST. DURATION (MINS)
                  </label>
                  <input
                    type="number"
                    value={durationMins}
                    onChange={e => setDurationMins(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                    GRACE PERIOD (MINS)
                  </label>
                  <input
                    type="number"
                    value={graceTimeMins}
                    onChange={e => setGraceTimeMins(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-[#1b2438] border border-slate-700/60 rounded-xl text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: TARGET AUDIENCE & RULES */}
          {currentStep === 3 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1">
                  TARGET AUDIENCE
                </label>
                <div className="grid grid-cols-2 p-1 bg-[#1b2438] rounded-xl border border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setTargetAudience('student')}
                    className={`py-2 text-xs font-bold rounded-lg transition ${
                      targetAudience === 'student' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'
                    }`}
                  >
                    STUDENT AUDIENCE
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetAudience('aspirant')}
                    className={`py-2 text-xs font-bold rounded-lg transition ${
                      targetAudience === 'aspirant' ? 'bg-blue-600 text-white shadow' : 'text-slate-400'
                    }`}
                  >
                    ASPIRANT AUDIENCE
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                  SECURITY RULES
                </label>
                <div className="space-y-2">
                  <label className="flex items-center justify-between p-3 bg-[#1b2438] border border-slate-700/60 rounded-xl cursor-pointer">
                    <span className="text-xs font-semibold text-slate-200">Fullscreen Required</span>
                    <input
                      type="checkbox"
                      checked={fullscreenRequired}
                      onChange={e => setFullscreenRequired(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded bg-slate-800 border-slate-700"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 bg-[#1b2438] border border-slate-700/60 rounded-xl cursor-pointer">
                    <span className="text-xs font-semibold text-slate-200">Tab Switch Detection & Warning</span>
                    <input
                      type="checkbox"
                      checked={tabSwitchDetection}
                      onChange={e => setTabSwitchDetection(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded bg-slate-800 border-slate-700"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: REVIEW & SUBMIT */}
          {currentStep === 4 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-4 bg-[#1b2438] border border-slate-700/60 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">{title}</h3>
                  <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    role === 'admin'
                      ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                      : 'bg-amber-950/80 text-amber-400 border border-amber-800'
                  }`}>
                    {role === 'admin' ? 'APPROVED & READY' : 'READY FOR ADMIN REVIEW'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-800 pt-3">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">DATE & TIME</span>
                    <strong className="text-white">{examDate} @ {startTime}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">QUESTIONS ATTACHED</span>
                    <strong className="text-blue-400 font-mono">{mockData.questionsCount} Questions</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">TARGET AUDIENCE</span>
                    <strong className="text-white uppercase">{targetAudience}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">CREATOR ROLE</span>
                    <strong className="text-purple-400 uppercase">{role}</strong>
                  </div>
                </div>
              </div>

              {role === 'expert' && (
                <div className="p-3 bg-amber-950/40 border border-amber-800/60 rounded-xl text-xs text-amber-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-400" />
                  <span>
                    As an Expert creator, this mock test will be submitted to the <strong>Admin Session Approval Queue</strong>. Participants cannot access this mock until Admin approves it.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Buttons */}
        <div className="px-6 py-4 border-t border-slate-800 bg-[#0b132b]/60 flex items-center justify-between">
          {currentStep > 1 ? (
            <button
              onClick={() => setCurrentStep(prev => prev - 1)}
              className="px-4 py-2 bg-[#1b2438] hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
          ) : (
            <div></div>
          )}

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-[#1b2438] hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition border border-slate-700/60"
            >
              Cancel
            </button>

            {currentStep < 4 ? (
              <button
                onClick={() => setCurrentStep(prev => prev + 1)}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-lg shadow-blue-600/30"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmitMockSession}
                disabled={loading}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/25 transition flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {role === 'admin' ? 'Schedule & Publish Mock Session' : 'Submit Mock for Admin Approval'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
