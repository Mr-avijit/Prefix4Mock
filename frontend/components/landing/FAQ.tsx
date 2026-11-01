"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

const FAQS: FAQItem[] = [
  {
    id: "faq-1",
    question: "What is Prefix4Mock?",
    answer: "Prefix4Mock is West Bengal's premier mock test platform. We provide highly accurate, syllabus-aligned practice series and AI-powered performance diagnostics for competitive state exams and board classes."
  },
  {
    id: "faq-2",
    question: "Which exams can I prepare for on Prefix4Mock?",
    answer: "We support top state job exams including WBCS (Executive), WB Police (SI & Constable), Primary TET, and WBPSC Clerkship. For school students, we offer comprehensive Madhyamik (Class 10) and HS (Class 12) board series."
  },
  {
    id: "faq-3",
    question: "Are live mock tests available?",
    answer: "Yes! We regularly host scheduled Live Mock Tests that simulate real-time exam conditions, complete with negative marking, state-wide leaderboards, and instant rank predictions."
  },
  {
    id: "faq-4",
    question: "Can I track my performance after a mock test?",
    answer: "Absolutely. Every completed test generates an AI-powered scorecard highlighting your topic-wise accuracy, speed distribution curve, and personalized recommendations on weak areas."
  },
  {
    id: "faq-5",
    question: "Does Prefix4Mock provide detailed test analysis?",
    answer: "Yes. Every question includes a step-by-step written explanation, shortcuts for quantitative problems, and references. Premium plans also unlock expert video breakdowns."
  },
  {
    id: "faq-6",
    question: "Can students and aspirants choose different preparation plans?",
    answer: "Yes, we offer tailored subscriptions. The 'Student Pass' is designed for board and class preparation, while the 'Aspirant Pass' offers unlimited access to all administrative and police mock series."
  },
  {
    id: "faq-7",
    question: "Can I attempt mock tests from mobile?",
    answer: "Yes. Prefix4Mock is fully responsive and optimized for all mobile viewports, allowing you to practice questions, review analytics, and view rankings on the go."
  },
  {
    id: "faq-8",
    question: "How can I get started with Prefix4Mock?",
    answer: "Simply click the 'Login' button in the navigation header, create a free account, choose your target goal, and start practicing with our daily free quizzes and mock tests."
  }
];

function FAQCard({
  id,
  question,
  answer,
  isOpen,
  onToggle
}: {
  id: string;
  question: string;
  answer: string;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={`rounded-2xl border transition-all duration-300 overflow-hidden ${
        isOpen
          ? "bg-white dark:bg-slate-900 border-indigo-200/60 dark:border-indigo-500/30 shadow-sm shadow-indigo-500/5"
          : "bg-slate-50 dark:bg-slate-900/50 border-slate-200/60 dark:border-white/[0.06] hover:border-slate-300/60 dark:hover:border-white/10 hover:bg-white dark:hover:bg-slate-900/80"
      }`}
    >
      <button
        id={`faq-question-${id}`}
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={`faq-answer-${id}`}
        className="w-full text-left px-6 py-5 flex items-center justify-between gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 rounded-2xl"
      >
        {/* Left accent bar on open */}
        {isOpen && (
          <span className="absolute left-0 top-3 bottom-3 w-[3px] bg-indigo-500 rounded-r-full" aria-hidden="true" />
        )}
        <span className={`font-bold text-base sm:text-lg leading-tight transition-colors ${
          isOpen ? "text-indigo-700 dark:text-indigo-300" : "text-slate-800 dark:text-slate-100"
        }`}>
          {question}
        </span>
        <span className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-full border transition-all duration-300 ${
          isOpen
            ? "bg-indigo-50 dark:bg-indigo-900/40 border-indigo-200 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400"
            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400"
        }`}>
          <svg
            className={`w-4 h-4 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
          </svg>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={`faq-answer-${id}`}
            role="region"
            aria-labelledby={`faq-question-${id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
          >
            <div className="px-6 pb-6 text-slate-600 dark:text-slate-400 text-sm sm:text-[15px] leading-relaxed border-t border-slate-100 dark:border-white/5 pt-4">
              {answer}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function FAQ() {
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleFaq = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section id="faq" className="py-24 bg-slate-50 dark:bg-slate-900/50 transition-colors duration-300">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="text-center mb-12">
          <p className="text-indigo-600 dark:text-indigo-400 font-bold tracking-wide uppercase text-xs sm:text-sm mb-3">
            Frequently Asked Questions
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white mb-4 font-heading">
            Everything You Need to Know
          </h2>
          <p className="text-slate-500 dark:text-slate-400 max-w-2xl mx-auto text-sm sm:text-base">
            Quick answers about Prefix4Mock, mock tests, performance analytics, subscriptions, and exam preparation.
          </p>
        </div>

        {/* Animated Beam Divider */}
        <div className="h-[1px] bg-slate-200/60 dark:bg-white/5 relative overflow-hidden mb-10">
          <motion.div
            className="absolute top-0 bottom-0 w-36 bg-gradient-to-r from-transparent via-indigo-500 to-transparent"
            animate={{ left: ["-150px", "100%"] }}
            transition={{
              repeat: Infinity,
              duration: 3.5,
              ease: "easeInOut"
            }}
          />
        </div>

        {/* FAQ Accordion List */}
        <div className="space-y-3 relative">
          {FAQS.map((faq) => (
            <FAQCard
              key={faq.id}
              id={faq.id}
              question={faq.question}
              answer={faq.answer}
              isOpen={openId === faq.id}
              onToggle={() => toggleFaq(faq.id)}
            />
          ))}
        </div>

        {/* Bottom CTA */}
        <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-10">
          Still have questions?{" "}
          <a
            href="#"
            className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline"
          >
            Contact our support team →
          </a>
        </p>

      </div>
    </section>
  );
}
