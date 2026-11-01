import { Exam, LiveMock, PricingPlan, ComparisonFeature, ExpertProfile, Testimonial, FAQItem } from "./types";

export const EXAMS: Exam[] = [
  {
    id: "wbcs",
    name: "WBCS Executive",
    category: "competitive",
    subcategory: "WB PSC",
    description: "West Bengal Civil Services Exam - Prelims & Mains complete series.",
  },
  {
    id: "wbp-constable",
    name: "WB Police Constable",
    category: "competitive",
    subcategory: "WBPRB",
    description: "Specialized mock tests matching the latest WBP Constable recruitment pattern.",
  },
  {
    id: "wbp-si",
    name: "WB Police Sub Inspector (SI)",
    category: "competitive",
    subcategory: "WBPRB",
    description: "Full-length mock tests covering General Studies, Arithmetic, and Reasoning.",
  },
  {
    id: "wbpsc-clerkship",
    name: "WBPSC Clerkship",
    category: "competitive",
    subcategory: "WB PSC",
    description: "English, GK, and Arithmetic mock series for clerical post recruitment.",
  },
  {
    id: "primary-tet",
    name: "WB Primary TET",
    category: "competitive",
    subcategory: "WBBPE",
    description: "Child Development, Language, Mathematics, and EVS series.",
  },
  {
    id: "rail-group-d",
    name: "Railway Group D",
    category: "competitive",
    subcategory: "RRB",
    description: "Comprehensive General Science, Maths, and GK tests for Railway Group D.",
  },
  {
    id: "class-10-board",
    name: "Class 10 (Madhyamik)",
    category: "school",
    subcategory: "WBBSE",
    description: "All subjects mock preparation for West Bengal Board Secondary Exams.",
  },
  {
    id: "class-12-board",
    name: "Class 12 (Higher Secondary)",
    category: "school",
    subcategory: "WBCHSE",
    description: "Science, Commerce, and Arts stream-specific mock series.",
  },
  {
    id: "class-9-annual",
    name: "Class 9 Annual Exams",
    category: "school",
    subcategory: "WBBSE",
    description: "Subjective chapter tests and full mock tests for Class 9 preparation.",
  },
  {
    id: "class-8-prep",
    name: "Class 8 Annual Prep",
    category: "school",
    subcategory: "WBBSE",
    description: "Foundation building tests for Science, Math, and Languages.",
  },
];

export const LIVE_MOCKS: LiveMock[] = [
  {
    id: "mock-wbcs-prelims",
    name: "WBCS Prelims 2026 – Mock 08",
    status: "live",
    questionsCount: 200,
    durationMinutes: 150,
    maxMarks: 200,
    participantsCount: 3412,
    emoji: "🏛",
    startTime: new Date().toISOString(),
  },
  {
    id: "mock-wbp-constable",
    name: "WBP Constable Full Length Mock – 03",
    status: "live",
    questionsCount: 85,
    durationMinutes: 60,
    maxMarks: 85,
    participantsCount: 2854,
    emoji: "🚔",
    startTime: new Date().toISOString(),
  },
  {
    id: "mock-tet-primary",
    name: "WB Primary TET Child Pedagogy Mock",
    status: "upcoming",
    questionsCount: 150,
    durationMinutes: 150,
    maxMarks: 150,
    participantsCount: 1420,
    emoji: "✏",
    // 3 hours from now
    startTime: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "mock-clerkship-gk",
    name: "WBPSC Clerkship General Studies Booster",
    status: "completed",
    questionsCount: 40,
    durationMinutes: 30,
    maxMarks: 40,
    participantsCount: 4890,
    emoji: "💼",
    startTime: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  },
];

export const PRICING_PLANS: PricingPlan[] = [
  // Student plans
  {
    id: "student-basic",
    name: "Basic Prep",
    price: 99,
    period: "month",
    billing: "Billed monthly",
    category: "student",
    note: "Great for Class 5-10 school exams.",
    features: [
      "Subject-wise Mock Tests",
      "Chapter Tests for all subjects",
      "Performance Dashboard access",
      "Standard support",
    ],
    cta: "Start Basic Prep",
  },
  {
    id: "student-pro",
    name: "Board Master",
    price: 199,
    period: "month",
    billing: "Billed monthly",
    category: "student",
    badge: "Popular Plan",
    isPopular: true,
    note: "Perfect for Madhyamik & HS board aspirants.",
    features: [
      "Everything in Basic Prep",
      "Full Board Mock Exam series",
      "AI Performance Analytics report",
      "Previous Year Questions key keys",
      "Leaderboards & Rank Predictions",
    ],
    cta: "Go Board Master",
  },
  // Aspirant plans
  {
    id: "aspirant-pass",
    name: "Aspirant Pass",
    price: 249,
    period: "month",
    billing: "Billed monthly",
    category: "aspirant",
    note: "Comprehensive access to all state job exams.",
    features: [
      "Access to WBCS, WBP, TET, SSC & Rail Mocks",
      "200+ Full-Length Live Mock Exams",
      "AI Weakness Detection & Speed Analytics",
      "Exclusive Expert Video Explanations",
      "Active Peer Group Forums",
    ],
    cta: "Get Aspirant Pass",
  },
];

export const COMPARISON_FEATURES: ComparisonFeature[] = [
  {
    name: "Unlimited Mock Tests",
    student: { "1m": true, "3m": true, "6m": true, "12m": true },
    aspirant: { "1m": true, "3m": true, "6m": true, "12m": true },
  },
  {
    name: "Chapter & Subjective Tests",
    student: { "1m": true, "3m": true, "6m": true, "12m": true },
    aspirant: { "1m": true, "3m": true, "6m": true, "12m": true },
  },
  {
    name: "AI Performance Analytics",
    student: { "1m": false, "3m": true, "6m": true, "12m": true },
    aspirant: { "1m": false, "3m": true, "6m": true, "12m": true },
  },
  {
    name: "Rank Predictor & Leaderboard",
    student: { "1m": false, "3m": true, "6m": true, "12m": true },
    aspirant: { "1m": true, "3m": true, "6m": true, "12m": true },
  },
  {
    name: "Previous Year Solved Papers",
    student: { "1m": "Basic Only", "3m": true, "6m": true, "12m": true },
    aspirant: { "1m": true, "3m": true, "6m": true, "12m": true },
  },
  {
    name: "Expert Doubt Resolution Support",
    student: { "1m": false, "3m": false, "6m": "Email Support", "12m": "Priority chat" },
    aspirant: { "1m": false, "3m": "Email Support", "6m": "Priority Chat", "12m": "1-on-1 Call Monthly" },
  },
  {
    name: "Offline PDF Question Downloads",
    student: { "1m": false, "3m": false, "6m": true, "12m": true },
    aspirant: { "1m": false, "3m": true, "6m": true, "12m": true },
  },
];

export const EXPERTS: ExpertProfile[] = [
  {
    id: "exp-priya",
    name: "Priya Dutta",
    specialization: "Maths Wizard",
    experience: "ex-WBCS Officer • 8+ Years",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=300",
    rating: 4.9,
    studentsCount: "15k+",
    badge: "WBCS Ranker",
  },
  {
    id: "exp-amit",
    name: "Amit Roy",
    specialization: "Reasoning Expert",
    experience: "GATE Topper • 6+ Years",
    avatar: "https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=300",
    rating: 4.8,
    studentsCount: "12k+",
  },
  {
    id: "exp-sneha",
    name: "Sneha Das",
    specialization: "English Educator",
    experience: "M.A. English • 5+ Years",
    avatar: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?auto=format&fit=crop&q=80&w=300",
    rating: 4.9,
    studentsCount: "8k+",
  },
  {
    id: "exp-rohan",
    name: "Rohan Sen",
    specialization: "General Awareness",
    experience: "Railway Expert • 7+ Years",
    avatar: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=300",
    rating: 4.7,
    studentsCount: "10k+",
  },
];

export const TESTIMONIALS: Testimonial[] = [
  {
    id: "test-1",
    name: "Subrata Banerjee",
    role: "Aspirant",
    exam: "Cleared WBCS 2024",
    quote: "Prefix Mock Test transformed my preparation. The AI analytics accurately pointed out that my Modern History section was weak. I improved it and cleared the exam!",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=150",
  },
  {
    id: "test-2",
    name: "Ananya Maity",
    role: "Student",
    exam: "96.4% in Madhyamik 2025",
    quote: "The chapter-wise test Series for Physics and Mathematics kept my concepts super clear. The instant evaluation felt like having a personal tutor beside me.",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150",
  },
  {
    id: "test-3",
    name: "Rahul Karmakar",
    role: "Aspirant",
    exam: "Selected WBP Sub Inspector",
    quote: "The real exam simulation of WBP live mock tests is unbeatable. Managing time during mock tests helped me stay calm on the actual exam day.",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150",
  },
];

export const FAQS: FAQItem[] = [
  {
    id: "faq-1",
    question: "What is Prefix Mock Test?",
    answer: "Prefix Mock Test is West Bengal's #1 exam preparation platform providing high-quality mock test series, detailed diagnostic scorecards, and live peer rankings for competitive state exams and school boards.",
  },
  {
    id: "faq-2",
    question: "Which exams are supported?",
    answer: "We support major state exams including WBCS (Civil Services), West Bengal Police (SI & Constable), Primary TET, Clerkship, Railway exams, and WBBSE/WBCHSE school board classes (Class 5 to 12).",
  },
  {
    id: "faq-3",
    question: "Can I take free mock tests?",
    answer: "Yes! Every registered user receives access to foundational free mock tests and daily quizzes. Premium series require a Student or Aspirant prep pass subscription.",
  },
  {
    id: "faq-4",
    question: "How does AI performance analysis work?",
    answer: "Our engine tracks your response times, accuracy per topic, and speed curves. It identifies your core weakness tags and predicts your state-wide leaderboard percentile.",
  },
  {
    id: "faq-5",
    question: "Can experts or teachers create questions?",
    answer: "Yes. Registered educators and verified experts can submit questions through the dedicated Expert Dashboard. All submissions undergo structural audits before going live.",
  },
];
