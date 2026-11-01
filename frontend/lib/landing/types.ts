export interface Exam {
  id: string;
  name: string;
  category: "competitive" | "school";
  subcategory: string;
  description: string;
}

export interface LiveMock {
  id: string;
  name: string;
  status: "live" | "upcoming" | "completed";
  questionsCount: number;
  durationMinutes: number;
  maxMarks: number;
  participantsCount: number;
  emoji: string;
  startTime: string; // ISO string for timer calculation
}

export interface PricingPlan {
  id: string;
  name: string;
  price: number;
  period: string;
  billing: string;
  category: "student" | "aspirant";
  badge?: string;
  note: string;
  features: string[];
  cta: string;
  isPopular?: boolean;
}

export interface ComparisonFeature {
  name: string;
  student: {
    "1m": boolean | string;
    "3m": boolean | string;
    "6m": boolean | string;
    "12m": boolean | string;
  };
  aspirant: {
    "1m": boolean | string;
    "3m": boolean | string;
    "6m": boolean | string;
    "12m": boolean | string;
  };
}

export interface ExpertProfile {
  id: string;
  name: string;
  specialization: string;
  experience: string;
  avatar: string;
  rating: number;
  studentsCount: string;
  badge?: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  exam: string;
  quote: string;
  avatar: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}
