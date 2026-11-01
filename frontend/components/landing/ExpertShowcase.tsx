"use client";

import React, { useRef, useState } from "react";

interface Expert {
  name: string;
  subject: string;
  rating: string;
  desc: string;
  students: string;
  img: string;
}

const EXPERTS: Expert[] = [
  {
    name: "Priya Dutta",
    subject: "Maths Wizard",
    rating: "4.9",
    desc: "ex-WBCS Officer • 8+ Years",
    students: "15k+",
    img: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=800",
  },
  {
    name: "Amit Roy",
    subject: "Reasoning",
    rating: "4.8",
    desc: "GATE Topper • 6+ Years",
    students: "12k+",
    img: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=800",
  },
  {
    name: "Sneha Das",
    subject: "English",
    rating: "4.9",
    desc: "M.A. English • 5+ Years",
    students: "8k+",
    img: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&q=80&w=800",
  },
  {
    name: "Rohan Sen",
    subject: "General Awareness",
    rating: "4.7",
    desc: "Railway Expert • 7+ Years",
    students: "10k+",
    img: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=600",
  },
  {
    name: "Dr. S. K. Bose",
    subject: "Science",
    rating: "5.0",
    desc: "PhD Physics • 12+ Years",
    students: "5.2k+",
    img: "https://images.unsplash.com/photo-1558222218-b7b54eede3f3?auto=format&fit=crop&q=80&w=800",
  },
];

export default function ExpertShowcase() {
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Scroll handler to sync dots
  const handleScroll = () => {
    if (!carouselRef.current) return;
    const { scrollLeft } = carouselRef.current;
    
    // First card offset
    const card = carouselRef.current.querySelector(".snap-center") as HTMLElement;
    if (!card) return;
    const cardWidth = card.offsetWidth + 32; // card + gap
    
    const index = Math.round(scrollLeft / cardWidth);
    setActiveIndex(index % EXPERTS.length);
  };

  const scrollToIndex = (index: number) => {
    if (!carouselRef.current) return;
    const card = carouselRef.current.querySelector(".snap-center") as HTMLElement;
    if (!card) return;
    const cardWidth = card.offsetWidth + 32;

    carouselRef.current.scrollTo({
      left: index * cardWidth,
      behavior: "smooth",
    });
    setActiveIndex(index);
  };

  const handleNext = () => {
    if (!carouselRef.current) return;
    const nextIdx = (activeIndex + 1) % EXPERTS.length;
    scrollToIndex(nextIdx);
  };

  const handlePrev = () => {
    if (!carouselRef.current) return;
    const prevIdx = (activeIndex - 1 + EXPERTS.length) % EXPERTS.length;
    scrollToIndex(prevIdx);
  };

  return (
    <section id="experts" className="py-24 bg-white dark:bg-slate-950 overflow-hidden transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row justify-between items-center md:items-end mb-12 gap-4 text-center md:text-left">
          <div>
            <h2 className="text-indigo-600 dark:text-indigo-400 font-bold tracking-wide uppercase text-sm mb-3">
              Learn from Masters
            </h2>
            <h3 className="text-3xl font-bold text-slate-900 dark:text-white">
              Our Top <span className="text-slate-500 dark:text-slate-400">Experts</span>
            </h3>
          </div>
        </div>

        {/* Carousel Wrapper */}
        <div className="relative group/carousel">
          {/* Navigation Button: Prev */}
          <button
            id="expert-prev"
            onClick={handlePrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-40 w-12 h-12 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-white hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 hover:border-indigo-500 hover:scale-110 transition-all disabled:opacity-0 disabled:cursor-not-allowed hidden md:flex cursor-pointer"
            aria-label="Previous Expert"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Navigation Button: Next */}
          <button
            id="expert-next"
            onClick={handleNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-40 w-12 h-12 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-white hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 hover:border-indigo-500 hover:scale-110 transition-all hidden md:flex cursor-pointer"
            aria-label="Next Expert"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* Carousel Container */}
          <div
            id="experts-carousel"
            ref={carouselRef}
            onScroll={handleScroll}
            className="flex gap-8 overflow-x-auto snap-x snap-mandatory px-4 md:px-20 py-12 scroll-smooth hide-scrollbar"
          >
            {EXPERTS.map((exp) => (
              <div
                key={exp.name}
                className="min-w-full md:min-w-[calc(33.333%-22px)] snap-center group relative transform transition-all hover:-translate-y-2 duration-300"
              >
                <div className="absolute -inset-0.5 bg-gradient-to-br from-indigo-500/20 to-purple-500/0 rounded-[2.5rem] opacity-0 group-hover:opacity-100 blur-lg transition duration-500"></div>
                <div className="relative h-[400px] rounded-[2rem] overflow-hidden bg-white dark:bg-slate-900 border border-slate-100 dark:border-white/5 shadow-2xl">
                  {/* Image */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={exp.img}
                    alt={exp.name}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-white via-white/85 to-transparent dark:from-slate-950 dark:via-slate-950/60 dark:to-transparent opacity-80 group-hover:opacity-90 transition-opacity"></div>

                  {/* Badges */}
                  <div className="absolute top-6 left-6 flex flex-wrap gap-2">
                    <span className="px-3 py-1.5 rounded-full bg-slate-900/10 dark:bg-white/10 backdrop-blur-md border border-slate-900/15 dark:border-white/10 text-slate-800 dark:text-white text-[11px] font-bold uppercase tracking-wider shadow-sm mr-2">
                      {exp.subject}
                    </span>
                    <span className="px-2 py-1.5 rounded-full bg-amber-500/20 backdrop-blur-md border border-amber-500/20 text-amber-400 text-xs flex items-center gap-1 font-bold">
                      <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"></path>
                      </svg>
                      {exp.rating}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="absolute bottom-0 left-0 right-0 p-8 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-500">
                    <h4 className="text-3xl font-bold text-slate-900 dark:text-white mb-2 tracking-tight group-hover:text-indigo-650 dark:group-hover:text-indigo-400 transition-colors">
                      {exp.name}
                    </h4>
                    <p className="text-base text-slate-600 dark:text-slate-300 mb-6 font-medium border-l-2 border-indigo-500 pl-3">
                      {exp.desc}
                    </p>

                    <div className="grid grid-cols-2 gap-4 border-t border-slate-200 dark:border-white/10 pt-6 mt-2 transition-all duration-300">
                      <div className="text-center">
                        <p className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1">Students</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white">{exp.students}</p>
                      </div>
                      <button className="bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-white text-white dark:hover:text-indigo-700 rounded-xl font-bold text-sm shadow-lg shadow-indigo-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer px-3 py-2">
                        View Profile
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Dots Pagination */}
          <div id="expert-dots" className="flex justify-center gap-2 mt-8">
            {EXPERTS.map((_, idx) => (
              <button
                key={idx}
                onClick={() => scrollToIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  activeIndex === idx ? "w-8 bg-indigo-600" : "w-2 bg-slate-300 dark:bg-slate-700"
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
