"use client";

import React from "react";
import toast from "react-hot-toast";
import ShortLogo from "@/components/shared/ShortLogo";
import {
  UsersIcon,
  ShieldCheckIcon,
  SparklesIcon
} from "@animateicons/react/lucide";

export default function Footer() {
  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Subscription Success\nThank you for subscribing to Prefix updates.");
  };

  return (
    <footer id="footer" className="relative theme-dark-section overflow-hidden border-t border-slate-900/80 pt-16 pb-8 font-sans h-auto animate-fadeIn">
      {/* Background Grid Pattern & Radial Purple Glow Accents */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none"></div>
      <div className="absolute top-0 left-1/4 w-80 h-80 bg-purple-600/5 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-indigo-600/5 rounded-full blur-[120px] pointer-events-none"></div>

      {/* Container */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[320px_1fr_1fr_1fr_1fr] gap-10 items-start pb-12 border-b border-slate-900/60">
          
          {/* Brand Column */}
          <div className="space-y-5 text-center md:text-left col-span-1 lg:col-span-1">
            <a href="#" className="inline-flex items-center justify-center md:justify-start gap-2.5 group">
              <ShortLogo className="w-9 h-9" iconClassName="w-[55%] h-[55%]" />
              <span className="text-xl font-extrabold tracking-tight text-white font-outfit uppercase">
                PREFIX4MOCK<span className="text-indigo-500">.</span>
              </span>
            </a>

            <p className="text-xs text-slate-400 leading-relaxed max-w-sm font-medium mx-auto md:mx-0">
              West Bengal&apos;s #1 AI Powered Learning Platform for School, Board &amp; Competitive Exam Aspirants.
            </p>

            {/* Quick Stats Pills */}
            <div className="flex flex-wrap justify-center md:justify-start gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/5 border border-white/10 dark:border-white/5 text-slate-200 backdrop-blur-md hover:bg-white/10 transition-all duration-300 cursor-default">
                <UsersIcon size={12} isAnimated={false} className="text-indigo-400" />
                <span>50,000+ Students</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/5 border border-white/10 dark:border-white/5 text-slate-200 backdrop-blur-md hover:bg-white/10 transition-all duration-300 cursor-default">
                <ShieldCheckIcon size={12} isAnimated={false} className="text-indigo-400" />
                <span>120+ Mock Tests</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-purple-500/10 border border-purple-500/20 text-purple-300 backdrop-blur-md hover:bg-purple-500/25 transition-all duration-300 cursor-default">
                <SparklesIcon size={12} isAnimated={false} className="text-purple-400" />
                <span>Trusted In WB</span>
              </span>
            </div>

            {/* Connect With Us */}
            <div className="pt-2">
              <span className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-3 font-outfit text-center md:text-left">
                CONNECT WITH US
              </span>
              <div className="flex items-center justify-center md:justify-start gap-2.5">
                {/* X */}
                <a
                  href="#"
                  aria-label="X (Twitter)"
                  className="w-8 h-8 rounded-full bg-slate-900/60 dark:bg-slate-950/40 border border-slate-800/80 hover:border-indigo-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-indigo-600/30 hover:shadow-md hover:shadow-indigo-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
                {/* Facebook */}
                <a
                  href="#"
                  aria-label="Facebook"
                  className="w-8 h-8 rounded-full bg-slate-900/60 dark:bg-slate-950/40 border border-slate-800/80 hover:border-blue-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-blue-600/30 hover:shadow-md hover:shadow-blue-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                </a>
                {/* Instagram */}
                <a
                  href="#"
                  aria-label="Instagram"
                  className="w-8 h-8 rounded-full bg-slate-900/60 border border-slate-800/80 hover:border-pink-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-pink-600/30 hover:shadow-md hover:shadow-pink-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                  </svg>
                </a>
                {/* LinkedIn */}
                <a
                  href="#"
                  aria-label="LinkedIn"
                  className="w-8 h-8 rounded-full bg-slate-900/60 dark:bg-slate-950/40 border border-slate-800/80 hover:border-blue-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-blue-600/30 hover:shadow-md hover:shadow-blue-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
                  </svg>
                </a>
                {/* YouTube */}
                <a
                  href="#"
                  aria-label="YouTube"
                  className="w-8 h-8 rounded-full bg-slate-900/60 dark:bg-slate-950/40 border border-slate-800/80 hover:border-red-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-red-600/30 hover:shadow-md hover:shadow-red-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                </a>
                {/* Telegram */}
                <a
                  href="#"
                  aria-label="Telegram"
                  className="w-8 h-8 rounded-full bg-slate-900/60 dark:bg-slate-950/40 border border-slate-800/80 hover:border-sky-500/50 flex items-center justify-center text-slate-400 hover:text-white hover:bg-sky-500/30 hover:shadow-md hover:shadow-sky-500/20 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 transition-all duration-300 backdrop-blur-md cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 0C5.37 0 0 5.37 0 12s5.37 12 12 12 12-5.37 12-12S18.63 0 12 0zm5.56 8.16l-2.02 9.52c-.15.68-.55.85-1.12.53l-3.08-2.27-1.49 1.43c-.16.16-.3.3-.61.3l.22-3.13 5.69-5.14c.25-.22-.05-.34-.38-.12l-7.03 4.43-3.03-.95c-.66-.21-.67-.66.14-.98l11.84-4.56c.55-.2 1.03.13.86.94z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>

          {/* Links Columns */}
          <div className="col-span-1 md:col-span-1 lg:col-span-3 xl:col-span-4 grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 lg:gap-8 items-start pt-6 md:pt-0 border-t md:border-t-0 border-slate-900/60 w-full">
            
            {/* Column 1 */}
            <div className="space-y-3.5 text-center md:text-left">
              <h4 className="text-[10px] font-bold text-slate-200 dark:text-slate-100 uppercase tracking-widest font-heading mb-4 text-center md:text-left">
                Competitive Exams
              </h4>
              <ul className="space-y-3 text-xs font-medium text-slate-400 text-center md:text-left">
                {["WBCS", "WB Police", "SSC", "Railway", "PSC"].map((name) => (
                  <li key={name} className="flex justify-center md:justify-start">
                    <a
                      href="#"
                      className="hover:text-indigo-400 hover:translate-x-0.5 transition-all duration-200 inline-block font-sans"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 2 */}
            <div className="space-y-3.5 text-center md:text-left">
              <h4 className="text-[10px] font-bold text-slate-200 dark:text-slate-100 uppercase tracking-widest font-heading mb-4 text-center md:text-left">
                Company
              </h4>
              <ul className="space-y-3 text-xs font-medium text-slate-400 text-center md:text-left">
                {["About", "Careers", "Privacy", "Contact"].map((name) => (
                  <li key={name} className="flex justify-center md:justify-start">
                    <a
                      href="#"
                      className="hover:text-indigo-400 hover:translate-x-0.5 transition-all duration-200 inline-block font-sans"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3 */}
            <div className="space-y-3.5 text-center md:text-left">
              <h4 className="text-[10px] font-bold text-slate-200 dark:text-slate-100 uppercase tracking-widest font-heading mb-4 text-center md:text-left">
                Resources
              </h4>
              <ul className="space-y-3 text-xs font-medium text-slate-400 text-center md:text-left">
                {["Blog", "Mock Tests", "Study Materials", "Notifications"].map((name) => (
                  <li key={name} className="flex justify-center md:justify-start">
                    <a
                      href="#"
                      className="hover:text-indigo-400 hover:translate-x-0.5 transition-all duration-200 inline-block font-sans"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4 */}
            <div className="space-y-3.5 text-center md:text-left">
              <h4 className="text-[10px] font-bold text-slate-200 dark:text-slate-100 uppercase tracking-widest font-heading mb-4 text-center md:text-left">
                Support
              </h4>
              <ul className="space-y-3 text-xs font-medium text-slate-400 text-center md:text-left">
                {[
                  { name: "Help Center", href: "/help-and-support" },
                  { name: "Community", href: "#" },
                  { name: "Live Chat", href: "/help-and-support" },
                  { name: "Email Support", href: "/help-and-support" },
                ].map((item) => (
                  <li key={item.name} className="flex justify-center md:justify-start">
                    <a
                      href={item.href}
                      className="hover:text-indigo-400 hover:translate-x-0.5 transition-all duration-200 inline-block font-sans"
                    >
                      {item.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Newsletter widget */}
            <div className="col-span-2 lg:col-span-4 xl:col-start-2 xl:col-span-3 pt-6 xl:pt-0 mt-4 xl:mt-[35px] w-full max-w-[650px] mx-auto xl:mx-0">
              <div className="p-5 rounded-2xl bg-slate-900/50 dark:bg-slate-950/30 border border-slate-200/10 dark:border-white/5 shadow-xl backdrop-blur-xl hover:border-indigo-500/30 transition-all duration-300 w-full">
                <div className="mb-3.5 text-center sm:text-left">
                  <span className="block text-[10px] font-extrabold uppercase tracking-widest text-slate-400 mb-1 font-outfit">
                    Subscribe to Newsletter
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium max-w-md">
                    Get weekly updates on WB exam notifications, syllabus revisions, and new daily quiz sets.
                  </p>
                </div>
                <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative flex-1 min-w-0 w-full">
                    {/* SVG Mail Envelope Icon */}
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <input
                      type="email"
                      id="footer-newsletter-email"
                      required
                      placeholder="Enter your email address"
                      className="w-full bg-slate-900/60 dark:bg-slate-900/30 border border-slate-700/80 dark:border-white/10 rounded-xl py-2 pl-10 pr-3 text-[12px] font-medium text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all font-sans h-[42px]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full sm:w-auto min-w-[120px] px-6 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-650 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs tracking-wider uppercase shrink-0 shadow-md shadow-indigo-500/25 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 h-[42px] flex items-center justify-center cursor-pointer"
                  >
                    Subscribe
                  </button>
                </form>
              </div>
            </div>

          </div>

        </div>

        {/* Bottom Bar */}
        <div className="pt-6 mt-6 border-t border-slate-900/60 flex flex-col md:flex-row items-center justify-between gap-4 text-[11px] font-medium text-slate-400 text-center md:text-left">
          <div>&copy; 2026 Prefix4Mock EdTech</div>
          
          <div className="flex items-center gap-3 text-slate-400 flex-wrap justify-center">
            <a href="#" className="hover:text-indigo-400 transition-colors">Privacy</a>
            <span className="text-slate-700">•</span>
            <a href="#" className="hover:text-indigo-400 transition-colors">Terms</a>
            <span className="text-slate-700">•</span>
            <a href="#" className="hover:text-indigo-400 transition-colors">Refund</a>
            <span className="text-slate-700">•</span>
            <a href="#" className="hover:text-indigo-400 transition-colors">Cookies</a>
            <span className="text-slate-700">•</span>
            <a href="#" className="hover:text-indigo-400 transition-colors">Sitemap</a>
          </div>

          <div className="flex items-center gap-1.5 text-slate-400 justify-center">
            <span>Made with</span>
            <span className="text-rose-500 animate-pulse">❤️</span>
            <span>in India</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
