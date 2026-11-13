'use client';

import React from 'react';
import {
  Layers,
  Zap,
  Globe,
  Users,
  BookOpen,
  Bookmark,
  FileText,
  Gauge,
  CheckCircle2,
  MinusCircle,
  Clock,
  Pencil,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  SlidersHorizontal,
} from 'lucide-react';
import { SessionConfigSummary } from './types';

interface SessionConfigSidebarProps {
  config: SessionConfigSummary;
  collapsed: boolean;
  isConfigured?: boolean;
  onToggleCollapse: () => void;
  onEditConfiguration: () => void;
}

export default function SessionConfigSidebar({
  config,
  collapsed,
  isConfigured = true,
  onToggleCollapse,
  onEditConfiguration,
}: SessionConfigSidebarProps) {
  const isQuiz = config.sessionType === 'quiz';

  const items = [
    {
      label: 'Session Type',
      value: isQuiz ? 'Quiz Session' : 'Mock Session',
      icon: isQuiz ? Zap : Layers,
    },
    {
      label: 'Language',
      value: config.language || 'Bengali',
      icon: Globe,
    },
    {
      label: 'Target Audience',
      value: config.targetAudienceLabel || 'Student + Aspirant',
      icon: Users,
    },
    {
      label: 'Subject',
      value: config.subject || 'All Subjects',
      icon: BookOpen,
    },
    {
      label: 'Class Level',
      value: config.classLevel || 'All Classes',
      icon: Bookmark,
    },
    {
      label: 'Exam Category',
      value: config.examCategory || 'General',
      icon: FileText,
    },
    {
      label: 'Difficulty',
      value: config.difficulty || 'Mixed',
      icon: Gauge,
    },
    {
      label: 'Marks per Question',
      value: config.marksPerQuestion || '1.00',
      icon: CheckCircle2,
    },
    {
      label: 'Negative Marks',
      value: config.negativeMarks || '0.00',
      icon: MinusCircle,
    },
    {
      label: 'Duration',
      value: `${config.durationMins} Minutes`,
      icon: Clock,
    },
  ];

  if (collapsed) {
    return (
      <aside
        data-testid="session-config-sidebar"
        data-collapsed="true"
        aria-label="Session Configuration (Collapsed)"
        className="relative flex lg:flex-col items-center justify-between lg:justify-start gap-2.5 rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-2.5 lg:w-12 shrink-0 transition-all duration-200 motion-reduce:transition-none"
      >
        <button
          type="button"
          data-testid="config-collapse-toggle"
          aria-expanded="false"
          aria-label="Expand session configuration"
          onClick={onToggleCollapse}
          className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-blue-500 ${
            isQuiz
              ? 'bg-purple-50 dark:bg-[#17122D] border-purple-200 dark:border-purple-500/35 text-purple-600 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-[#211940]'
              : 'bg-blue-50 dark:bg-[#0F1E3C] border-blue-200 dark:border-blue-500/35 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-[#162B54]'
          }`}
          title="Expand Session Configuration"
        >
          <ChevronsRight className="w-4 h-4" />
        </button>

        {/* Compact mobile/tablet summary when collapsed horizontally */}
        <div className="flex lg:hidden items-center gap-2 min-w-0 flex-1">
          <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
            {isQuiz ? 'Quiz Session' : 'Mock Session'} • {config.subject} • {config.durationMins}m
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 shrink-0">
            Configured
          </span>
        </div>

        {/* Desktop vertical strip */}
        <div className="hidden lg:flex flex-col items-center gap-3 py-2 text-slate-500 dark:text-[#7A8EAC]">
          <span
            className="text-[10px] font-bold uppercase tracking-widest select-none [writing-mode:vertical-rl] rotate-180"
          >
            Session Config
          </span>
          <span className="w-2 h-2 rounded-full bg-emerald-500" title="Configured" />
        </div>

        <button
          type="button"
          onClick={onEditConfiguration}
          aria-label="Edit Configuration"
          className="lg:mt-auto w-8 h-8 rounded-lg border border-slate-200 dark:border-[#243252] bg-slate-50 dark:bg-[#10182B] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer transition-colors"
          title="Edit Configuration"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      data-testid="session-config-sidebar"
      data-collapsed="false"
      aria-label="Session Configuration"
      className="relative rounded-xl border border-slate-200 dark:border-[#18233C] bg-white dark:bg-[#0B1222] p-3.5 w-full lg:w-[218px] xl:w-[220px] min-[1400px]:w-[244px] shrink-0 flex flex-col justify-between transition-all duration-200 motion-reduce:transition-none"
    >
      {/* Floating desktop collapse pill straddling the right border matching reference */}
      <button
        type="button"
        data-testid="config-collapse-toggle"
        aria-expanded="true"
        aria-label="Collapse session configuration"
        onClick={onToggleCollapse}
        title="Collapse Session Configuration"
        className="hidden lg:flex items-center justify-center w-6 h-10 rounded-full border border-slate-200 dark:border-[#253659] bg-white dark:bg-[#111C35] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-blue-500/50 shadow-sm absolute top-1/2 -right-3 -translate-y-1/2 z-20 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        <ChevronsLeft className="w-3.5 h-3.5" />
      </button>

      <div>
        {/* Panel Header */}
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-[#15203A]">
          <div className="space-y-1">
            <h2 className="text-[13px] font-bold text-slate-900 dark:text-white tracking-tight">
              Session Configuration
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                isConfigured
                  ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                  : 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25'
              }`}
            >
              {isConfigured ? (
                <>
                  Configured <span aria-hidden="true">✓</span>
                </>
              ) : (
                'Title Required'
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse configuration section"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#131E38] cursor-pointer transition-colors"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Configuration Summary Rows (Responsive grid on small screens, crisp vertical stack on lg+) */}
        <dl className="mt-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 divide-y divide-slate-200/70 dark:divide-[#141E36]/90">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-center gap-2.5 py-2 px-1 lg:px-0.5"
              >
                <div
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    isQuiz
                      ? 'bg-purple-50 dark:bg-[#14142E] border-purple-200/70 dark:border-purple-500/25 text-purple-600 dark:text-purple-400'
                      : 'bg-slate-100 dark:bg-[#111A30] border-slate-200/90 dark:border-[#1F2D4B] text-slate-600 dark:text-[#7896C8]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                </div>
                <div className="min-w-0 flex-1">
                  <dt className="text-[10px] font-medium text-slate-500 dark:text-[#7285A8] leading-tight truncate">
                    {item.label}
                  </dt>
                  <dd className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate">
                    {item.value}
                  </dd>
                </div>
              </div>
            );
          })}
        </dl>
      </div>

      {/* Bottom CTA: Edit Configuration */}
      <div className="pt-3 mt-1 border-t border-slate-200/80 dark:border-[#15203A]">
        <button
          type="button"
          data-testid="edit-configuration-btn"
          onClick={onEditConfiguration}
          className="w-full h-8.5 px-3 rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 hover:bg-slate-100 dark:bg-[#10182B] dark:hover:bg-[#16213A] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
          <span>Edit Configuration</span>
        </button>
      </div>
    </aside>
  );
}
