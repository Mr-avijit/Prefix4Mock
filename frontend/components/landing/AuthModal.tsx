"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import ShortLogo from "@/components/shared/ShortLogo";
import {
  XIcon,
  MailIcon,
  PhoneIcon,
  XIconHandle,
  MailIconHandle,
  PhoneIconHandle,
} from "@animateicons/react/lucide";
import {
  ChevronDown,
  GraduationCap,
  Target,
  Briefcase,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowRight,
  ArrowLeft,
  Loader2,
  FileText,
  HelpCircle,
  AlertTriangle,
  AlertCircle,
  LogOut,
  Sparkles,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
  UserCheck,
  UserPlus,
  Shield,
  User,
  UserRound,
  MapPinned,
  Building2,
  Map as MapIcon,
  Hash,
  Mail as MailLucide,
  Phone as PhoneLucide,
  Calendar as CalendarLucide,
  MapPin as MapPinLucide,
  Clock,
} from "lucide-react";
import { PremiumInput, VerifiedInput, PremiumSelect } from "@/components/ui/premium-input";
import { PUBLIC_ENV } from "@/lib/constants/env";
import { API_ENDPOINTS } from "@/lib/api-config";
import {
  sendEmailOtp,
  verifyEmailOtp,
  sendPhoneOtp,
  verifyPhoneOtp,
  upsertUserProfile,
  saveRegistrationDraft,
  getRegistrationDraft,
  deleteRegistrationDraft,
  getRegistrationStatusAction,
} from "@/lib/auth/actions";
import { getStatesAction } from "@/lib/auth/onboardingActions";
import { useAuth } from "@/hooks/useAuth";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
  REGEXP_ONLY_DIGITS,
} from "@/components/ui/interfaces-input-otp";
import { logger } from "@/lib/logger";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "signin" | "signup";
}

type AuthMode = "signin" | "signup" | "pending" | "rejected" | "suspended" | "blocked";
type SelectedRole = "student" | "aspirant" | "expert";
type LoginInputType = "none" | "email" | "phone";
type SignupInputType = "none" | "email" | "phone";
type LegalModalType = "none" | "terms" | "privacy" | "refund";

export type AuthScreen = "method-select" | "email-entry" | "phone-entry" | "otp-verify";
export type AuthMethod = "email" | "phone";

type OtpState =
  | "contact-entry"
  | "sending"
  | "otp-entry"
  | "verifying"
  | "authenticated"
  | "send-error"
  | "verify-error"
  | "expired"
  | "rate-limited";

export interface NormalizedUserIdentity {
  provider: "google" | "email" | "phone" | "none";
  name: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  dob: string | null;
}

export function extractNormalizedIdentity(user: unknown): NormalizedUserIdentity {
  if (!user || typeof user !== "object") {
    return { provider: "none", name: "", email: "", phone: "", avatarUrl: null, dob: null };
  }

  const u = user as {
    user_metadata?: Record<string, unknown>;
    identities?: Array<{ provider?: string; identity_data?: Record<string, unknown> }>;
    app_metadata?: { provider?: string };
    email?: string;
    phone?: string;
  };

  const meta = u.user_metadata || {};
  const identities = u.identities || [];
  const googleIdentity = identities.find((id) => id.provider === "google")?.identity_data || {};

  // Comprehensive extraction of avatar across all metadata and provider objects
  const avatarUrl =
    (meta.avatar_url as string) ||
    (meta.picture as string) ||
    (meta.photo as string) ||
    (meta.avatar as string) ||
    (googleIdentity.avatar_url as string) ||
    (googleIdentity.picture as string) ||
    (googleIdentity.photo as string) ||
    (googleIdentity.avatar as string) ||
    null;

  // Comprehensive extraction of full name
  const name =
    (meta.full_name as string) ||
    (meta.name as string) ||
    (googleIdentity.full_name as string) ||
    (googleIdentity.name as string) ||
    "";

  // Email & phone extraction
  const email = u.email || (meta.email as string) || (googleIdentity.email as string) || "";
  const phone = u.phone || (meta.phone as string) || "";

  // DOB extraction if available
  const rawDob =
    (meta.birthday as string) ||
    (meta.dob as string) ||
    (meta.birthdate as string) ||
    (googleIdentity.birthday as string) ||
    (googleIdentity.dob as string) ||
    null;

  let dob: string | null = null;
  if (rawDob && typeof rawDob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rawDob)) {
    dob = rawDob;
  }

  const provider =
    u.app_metadata?.provider === "google" ||
    (typeof meta.iss === "string" && meta.iss.includes("google")) ||
    identities.some((id) => id.provider === "google")
      ? "google"
      : email
      ? "email"
      : phone
      ? "phone"
      : "none";

  return {
    provider,
    name,
    email,
    phone,
    avatarUrl,
    dob,
  };
}

function maskEmail(email: string): string {
  if (!email || !email.includes("@")) return email;
  const [localPart, domain] = email.split("@");
  if (localPart.length <= 1) return `${localPart}***@${domain}`;
  if (localPart.length === 2) return `${localPart[0]}*@${domain}`;
  return `${localPart.slice(0, 2)}***@${domain}`;
}

function maskPhone(phone: string): string {
  if (!phone) return phone;
  const clean = phone.replace(/[\s\-()]+/g, "");
  if (clean.startsWith("+")) {
    const digitsOnly = clean.slice(1);
    if (digitsOnly.length >= 10) {
      const countryCode = clean.slice(0, clean.length - 10);
      const last4 = clean.slice(-4);
      return `${countryCode} ******${last4}`;
    }
  }
  const last4 = clean.slice(-4);
  return `+91 ******${last4}`;
}

export const COUNTRY_CALLING_CODES = [
  { code: "+91", label: "India", flag: "🇮🇳" },
  { code: "+1", label: "US / Canada", flag: "🇺🇸" },
  { code: "+44", label: "United Kingdom", flag: "🇬🇧" },
  { code: "+971", label: "United Arab Emirates", flag: "🇦🇪" },
  { code: "+61", label: "Australia", flag: "🇦🇺" },
  { code: "+65", label: "Singapore", flag: "🇸🇬" },
];

function cleanAndValidatePhone(phone: string, defaultCode: string = "+91"): { valid: boolean; normalized: string } {
  let clean = phone.trim().replace(/[\s\-()]+/g, "");
  if (!clean) return { valid: false, normalized: "" };
  if (clean.startsWith("+")) {
    const isE164 = /^\+[1-9]\d{6,14}$/.test(clean);
    return { valid: isE164, normalized: clean };
  }
  if (clean.startsWith("0")) {
    clean = clean.slice(1);
  }
  const full = `${defaultCode}${clean}`;
  const isE164 = /^\+[1-9]\d{6,14}$/.test(full);
  return { valid: isE164, normalized: full };
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(Math.max(0, seconds) / 60);
  const secs = Math.max(0, seconds) % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

const GENDER_OPTIONS = [
  { value: "male", label: "Male", icon: User },
  { value: "female", label: "Female", icon: UserCheck },
  { value: "other", label: "Other", icon: UserPlus },
  { value: "prefer_not_to_say", label: "Prefer not to say", icon: Shield },
];

const CAROUSEL_SLIDES = [
  {
    id: 1,
    title: "Enterprise Test Engine",
    subtitle: "Real exam timers, scorecards & performance analysis.",
    badge: "Official Taxonomy",
    icon: Sparkles,
    imageUrl: "https://images.unsplash.com/photo-1434030216411-0b793f4b4173?q=80&w=800&auto=format&fit=crop",
  },
  {
    id: 2,
    title: "AI-Powered Practice",
    subtitle: "Smart insights & adaptive competitive mock preparation.",
    badge: "Smart Analytics",
    icon: ShieldCheck,
    imageUrl: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=800&auto=format&fit=crop",
  },
  {
    id: 3,
    title: "Verified Security",
    subtitle: "Identity-backed registration & multi-tier RLS access control.",
    badge: "Secure Platform",
    icon: Lock,
    imageUrl: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?q=80&w=800&auto=format&fit=crop",
  },
  {
    id: 4,
    title: "Performance Analytics",
    subtitle: "Track accuracy, speed, subject strengths and weaknesses.",
    badge: "Live Scorecards",
    icon: GraduationCap,
    imageUrl: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?q=80&w=800&auto=format&fit=crop",
  },
];

const pageVariants = {
  enter: (direction: "left" | "right") => ({
    x: direction === "left" ? 40 : -40,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: "left" | "right") => ({
    x: direction === "left" ? -40 : 40,
    opacity: 0,
  }),
};

const authSlideVariants = {
  enter: (direction: "forward" | "back") => ({
    x: direction === "forward" ? 28 : -28,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: "forward" | "back") => ({
    x: direction === "forward" ? -28 : 28,
    opacity: 0,
  }),
};

// ─── Viewport-Aware Gender Dropdown Portal Component ─────────────────────────

interface GenderDropdownPortalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  selectedGender: string;
  onSelect: (value: string) => void;
}

function GenderDropdownPortal({
  isOpen,
  onClose,
  triggerRef,
  selectedGender,
  onSelect,
}: GenderDropdownPortalProps) {
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; placement: "top" | "bottom" } | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownHeight = 185;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow < dropdownHeight && rect.top > spaceBelow ? "top" : "bottom";

    const top = placement === "bottom" ? rect.bottom + 6 : rect.top - dropdownHeight - 6;
    setCoords({
      top: Math.max(8, top),
      left: Math.max(8, rect.left),
      width: rect.width,
      placement,
    });
  }, [triggerRef]);

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const handleScroll = () => updatePosition();
      const handleResize = () => updatePosition();
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();
      };
      const handleMouseDown = (e: MouseEvent) => {
        if (
          triggerRef.current &&
          !triggerRef.current.contains(e.target as Node) &&
          !(e.target as HTMLElement).closest(".gender-portal-dropdown")
        ) {
          onClose();
        }
      };

      window.addEventListener("scroll", handleScroll, true);
      window.addEventListener("resize", handleResize);
      window.addEventListener("keydown", handleKeyDown);
      document.addEventListener("mousedown", handleMouseDown);

      return () => {
        window.removeEventListener("scroll", handleScroll, true);
        window.removeEventListener("resize", handleResize);
        window.removeEventListener("keydown", handleKeyDown);
        document.removeEventListener("mousedown", handleMouseDown);
      };
    }
  }, [isOpen, updatePosition, onClose, triggerRef]);

  if (!mounted || !isOpen || !coords) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: coords.placement === "bottom" ? -8 : 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: coords.placement === "bottom" ? -8 : 8, scale: 0.98 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        style={{
          position: "fixed",
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${coords.width}px`,
        }}
        className="gender-portal-dropdown z-[99999] bg-background/95 border border-border rounded-2xl shadow-2xl backdrop-blur-xl p-1.5 space-y-1 text-xs"
      >
        {GENDER_OPTIONS.map((g) => {
          const isSelected = selectedGender === g.value;
          return (
            <button
              key={g.value}
              type="button"
              onClick={() => {
                onSelect(g.value);
                onClose();
              }}
              className={`w-full px-3 py-2 text-left rounded-xl text-xs font-medium transition-all flex items-center justify-between cursor-pointer ${
                isSelected
                  ? "bg-blue-600/20 text-blue-300 border border-blue-500/30 font-semibold shadow-sm"
                  : "text-foreground hover:bg-muted dark:hover:text-white"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <g.icon className={`w-3.5 h-3.5 ${isSelected ? "text-blue-400" : "text-muted-foreground"}`} />
                <span>{g.label}</span>
              </div>
              {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />}
            </button>
          );
        })}
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

// ─── Main AuthModal Component ──────────────────────────────────────────────────

export default function AuthModal({ isOpen, onClose, initialMode = "signin" }: AuthModalProps) {
  const { user, isRegistered, registrationDraftExists, refreshSession, logout, accountStatus, profile, roles, authResolutionStatus, accountAccessState, onboardingCompleted } = useAuth();
  const router = useRouter();

  const LAST_AUTH_METHOD_KEY = "prefix4mock:last-used-auth-method";
  const LEGACY_LAST_AUTH_KEY = "prefix4mock-last-auth-method";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [lastUsedMethod, setLastUsedMethod] = useState<"google" | "email_otp" | "phone_otp" | null>(null);
  const [availableStates, setAvailableStates] = useState<string[]>([]);

  useEffect(() => {
    let mounted = true;
    getStatesAction().then((res) => {
      if (mounted && res.success && res.data && res.data.length > 0) {
        const stateNames = res.data.map((s) => s.name);
        setAvailableStates(stateNames);
        setStateName((prev) => {
          if (prev) return prev;
          return stateNames.find((s) => s.toLowerCase().includes("west bengal")) || stateNames[0];
        });
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Read stored method client-safely on modal open and mount
  useEffect(() => {
    if (!isOpen) return;
    try {
      const stored = localStorage.getItem(LAST_AUTH_METHOD_KEY) || localStorage.getItem(LEGACY_LAST_AUTH_KEY);
      if (stored === "google" || stored === "email_otp" || stored === "phone_otp") {
        setLastUsedMethod(stored);
      } else {
        setLastUsedMethod(null);
      }
    } catch (_) {}
  }, [isOpen]);

  // Synchronize storage changes across tabs
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === LAST_AUTH_METHOD_KEY || e.key === LEGACY_LAST_AUTH_KEY) {
        const val = e.newValue;
        if (val === "google" || val === "email_otp" || val === "phone_otp") {
          setLastUsedMethod(val);
        } else {
          setLastUsedMethod(null);
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, []);

  const [selectedRole, setSelectedRole] = useState<SelectedRole>("student");

  // Directional Slide State
  const [slideDirection, setSlideDirection] = useState<"left" | "right">("left");

  // Left Branding Carousel State
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);

  // Signup Wizard Step (1: Verify, 2: Personal, 3: Address, 4: Legal)
  const [signupStep, setSignupStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftSaveStatus, setDraftSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const isSubmittingRef = useRef(false);
  const isVerifyingOtpRef = useRef(false);
  const autosaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isDraftLoadedRef = useRef(false);

  // Verification State
  const [otpState, setOtpState] = useState<OtpState>("contact-entry");
  const [timeLeft, setTimeLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [inlineError, setInlineError] = useState("");

  // Multi-Screen Auth Architecture
  const [authScreen, setAuthScreen] = useState<AuthScreen>("method-select");
  const [authMethod, setAuthMethod] = useState<AuthMethod>("email");
  const [authScreenDirection, setAuthScreenDirection] = useState<"forward" | "back">("forward");
  const [countryCode, setCountryCode] = useState<string>("+91");
  const [authEmail, setAuthEmail] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [loginOtp, setLoginOtp] = useState("");

  // Backward-compatible accessors for residual references
  const loginInputType: LoginInputType = authMethod;
  const signupInputType: SignupInputType = authMethod;
  const loginEmail = authEmail;
  const setLoginEmail = setAuthEmail;
  const signupEmail = authEmail;
  const setSignupEmail = setAuthEmail;
  const loginPhone = authPhone;
  const setLoginPhone = setAuthPhone;
  const signupPhone = authPhone;
  const setSignupPhone = setAuthPhone;
  const setLoginInputType = (val: LoginInputType) => {
    if (val === "email" || val === "phone") setAuthMethod(val);
  };
  const setSignupInputType = (val: SignupInputType) => {
    if (val === "email" || val === "phone") setAuthMethod(val);
  };

  // Verified Identity Information
  const [verifiedContact, setVerifiedContact] = useState("");
  const [verifiedProvider, setVerifiedProvider] = useState<"google" | "email" | "phone" | "none">("none");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isAvatarLoading, setIsAvatarLoading] = useState(true);
  const [isAvatarError, setIsAvatarError] = useState(false);

  // Personal Information fields
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("");
  const [dob, setDob] = useState("");
  const [isGenderDropdownOpen, setIsGenderDropdownOpen] = useState(false);
  const genderTriggerRef = useRef<HTMLButtonElement | null>(null);

  // Address Information fields
  const [addressLine, setAddressLine] = useState("");
  const [locality, setLocality] = useState("");
  const [stateName, setStateName] = useState("Delhi NCR");
  const [district, setDistrict] = useState("");
  const [pincode, setPincode] = useState("");

  // Legal Agreements State Model (Mandatory Review & Acceptance)
  const [legalState, setLegalState] = useState({
    terms: { opened: false, accepted: false },
    privacy: { opened: false, accepted: false },
    refund: { opened: false, accepted: false },
  });

  // Overlay modal state for Legal documents
  const [activeLegalModal, setActiveLegalModal] = useState<LegalModalType>("none");
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);

  const [otpLength, setOtpLength] = useState<number>(6);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const savedScrollPosition = useRef(0);

  // Icon refs for hover animations
  const closeIconRef = useRef<XIconHandle>(null);
  const emailToggleRef = useRef<MailIconHandle>(null);
  const phoneToggleRef = useRef<PhoneIconHandle>(null);

  // Smooth Mode Switcher with Directional Slide
  const handleSwitchMode = (targetMode: AuthMode) => {
    if (targetMode === mode) return;
    setSlideDirection(targetMode === "signup" ? "left" : "right");
    setMode(targetMode);
    setAuthScreen("method-select");
    setAuthScreenDirection("forward");
    setOtpState("contact-entry");
    setLoginOtp("");
    setResendCooldown(0);
    setTimeLeft(0);
    setInlineError("");
    setIsLoading(false);
    setLoadingText("");

    if (targetMode === "signin") {
      // Reset transient signup states
      setSignupStep(1);
      setVerifiedProvider("none");
      setVerifiedContact("");
      setShowResumePrompt(false);
    } else {
      // If incomplete registration exists, show the resume prompt screen
      if (user && !isRegistered && registrationDraftExists) {
        setShowResumePrompt(true);
      } else {
        setSignupStep(1);
        setShowResumePrompt(false);
      }
    }
  };

  // Load registration draft from database
  const loadDraft = useCallback(async () => {
    try {
      const res = await getRegistrationDraft();
      if (res.success && res.draft) {
        const { current_step, draft_data } = res.draft;
        if (draft_data) {
          if (draft_data.role) setSelectedRole(draft_data.role);
          if (draft_data.fullName) setFullName(draft_data.fullName);
          if (draft_data.gender) setGender(draft_data.gender);
          if (draft_data.dob) setDob(draft_data.dob);
          if (draft_data.addressLine) setAddressLine(draft_data.addressLine);
          if (draft_data.locality) setLocality(draft_data.locality);
          if (draft_data.stateName) setStateName(draft_data.stateName);
          if (draft_data.district) setDistrict(draft_data.district);
          if (draft_data.pincode) setPincode(draft_data.pincode);
          if (draft_data.legalState) setLegalState(draft_data.legalState);
        }
        const targetStep = Math.max(1, Math.min(4, Number(current_step) || 1)) as 1 | 2 | 3 | 4;
        setSignupStep(targetStep);
        isDraftLoadedRef.current = true;
        setDraftSaveStatus("saved");
        return { success: true, step: targetStep };
      }
      return { success: false };
    } catch (err) {
      logger.error("Failed to load registration draft");
      return { success: false };
    }
  }, []);

  // Debounced Autosave for Registration Drafts (Step 2, 3, 4)
  useEffect(() => {
    if (!isOpen || mode !== "signup" || !user || signupStep <= 1) return;

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    setDraftSaveStatus("saving");

    autosaveTimerRef.current = setTimeout(async () => {
      try {
        const payload = {
          role: selectedRole,
          fullName: fullName.trim(),
          gender,
          dob,
          addressLine: addressLine.trim(),
          locality: locality.trim(),
          stateName,
          district: district.trim(),
          pincode: pincode.trim(),
          legalState,
          clientTimestamp: Date.now(),
        };
        const res = await saveRegistrationDraft(signupStep, payload);
        if (res.success) {
          setDraftSaveStatus("saved");
        } else {
          setDraftSaveStatus("error");
        }
      } catch (err) {
        logger.error("[Autosave] Failed to persist draft");
        setDraftSaveStatus("error");
      }
    }, 800);

    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, [
    isOpen,
    mode,
    user,
    signupStep,
    selectedRole,
    fullName,
    gender,
    dob,
    addressLine,
    locality,
    stateName,
    district,
    pincode,
    legalState,
  ]);

  const [showResumePrompt, setShowResumePrompt] = useState<boolean>(false);
  const hasInitializedOpen = useRef(false);

  // PHASE 6: Centralized Auto-Close after confirmed sign-in across all methods (Google & Email OTP)
  useEffect(() => {
    if (!isOpen) return;

    if (mode === "signin" && authResolutionStatus === "resolved" && user) {
      if (accountAccessState === "approved_active" || accountAccessState === "approved_needs_onboarding") {
        onClose();
      } else if (accountAccessState === "registration_pending") {
        setMode("pending");
      } else if (accountAccessState === "rejected") {
        setMode("rejected");
      } else if (accountAccessState === "suspended" || accountAccessState === "blocked") {
        setMode("suspended");
      }
    }
  }, [isOpen, mode, authResolutionStatus, user, accountAccessState, onClose]);

  // Initialize modal mode and resume prompt state exactly once on modal open
  useEffect(() => {
    if (isOpen) {
      if (authResolutionStatus !== "resolved") return;

      if (!hasInitializedOpen.current) {
        hasInitializedOpen.current = true;
        
        if (accountAccessState === "registration_pending") {
          setMode("pending");
          setShowResumePrompt(false);
        } else if (accountAccessState === "rejected") {
          setMode("rejected");
          setShowResumePrompt(false);
        } else if (accountAccessState === "suspended" || accountAccessState === "blocked") {
          setMode("suspended");
          setShowResumePrompt(false);
        } else if (accountAccessState === "unregistered") {
          setMode("signup");
          if (registrationDraftExists) {
            setShowResumePrompt(true);
          } else {
            setSignupStep(1);
            setShowResumePrompt(false);
          }
        } else {
          setMode(initialMode);
          setShowResumePrompt(false);
        }
      }
    } else {
      hasInitializedOpen.current = false;
    }
  }, [isOpen, authResolutionStatus, accountAccessState, initialMode, registrationDraftExists]);

  // Scroll-lock effect
  useEffect(() => {
    if (isOpen) {
      const scrollY = window.scrollY;
      savedScrollPosition.current = scrollY;
      const originalOverflow = document.body.style.overflow;
      const originalPosition = document.body.style.position;
      const originalTop = document.body.style.top;
      const originalWidth = document.body.style.width;

      document.body.style.overflow = "hidden";
      document.body.style.position = "fixed";
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = "100%";

      return () => {
        document.body.style.overflow = originalOverflow;
        document.body.style.position = originalPosition;
        document.body.style.top = originalTop;
        document.body.style.width = originalWidth;
        window.scrollTo(0, scrollY);
      };
    }
  }, [isOpen]);

  // Reset local state when modal is closed
  useEffect(() => {
    if (!isOpen) {
      setAuthScreen("method-select");
      setAuthMethod("email");
      setAuthScreenDirection("forward");
      setAuthEmail("");
      setAuthPhone("");
      setLoginOtp("");
      setResendCooldown(0);
      setTimeLeft(0);
      setVerifiedContact("");
      setVerifiedProvider("none");
      setSignupStep(1);
      setOtpState("contact-entry");
      setFullName("");
      setGender("");
      setDob("");
      setAddressLine("");
      setLocality("");
      setStateName("Delhi NCR");
      setDistrict("");
      setPincode("");
      setInlineError("");
      setLoadingText("");
      setIsLoading(false);
      setShowResumePrompt(false);
    }
  }, [isOpen]);

  // Carousel autoplay timer
  useEffect(() => {
    if (!isOpen || isCarouselPaused) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % CAROUSEL_SLIDES.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [isOpen, isCarouselPaused]);

  // Robust User & Avatar Synchronization via Direct Supabase API Call
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const syncUserIdentity = async () => {
      setIsAvatarLoading(true);

      // 1. Process identity from hook state
      if (user && isMounted && !isRegistered && authResolutionStatus === "resolved") {
        const norm = extractNormalizedIdentity(user);
        if (norm.avatarUrl) {
          setAvatarUrl(norm.avatarUrl);
          setIsAvatarError(false);
        }
        if (norm.name && !fullName) setFullName(norm.name);
        if (norm.dob && !dob) setDob(norm.dob);

        if (norm.provider === "google") {
          setVerifiedProvider("google");
          setVerifiedContact(norm.email || "Google Account");
        } else if (norm.email) {
          setVerifiedProvider("email");
          setVerifiedContact(norm.email);
        } else if (norm.phone) {
          setVerifiedProvider("phone");
          setVerifiedContact(norm.phone);
        }

        if (mode === "signup" && signupStep === 1) {
          setSignupStep(2);
          setOtpState("authenticated");
        }
      }

      setIsAvatarLoading(false);
    };

    syncUserIdentity();

    return () => {
      isMounted = false;
    };
  }, [isOpen, user, mode, signupStep, fullName, dob]);

  // Timers for OTP (Guarded to only expire during active contact/otp-entry view)
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (timeLeft > 0 && otpState === "otp-entry") {
      interval = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setOtpState("expired");
            setInlineError("Verification code expired. Please request a new code.");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timeLeft, otpState]);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (resendCooldown > 0) {
      interval = setInterval(() => {
        setResendCooldown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendCooldown]);

  if (!isOpen) return null;

  // Google OAuth flow (Direct Backend Google OAuth — Decoupled from Supabase Auth)
  const handleGoogleSignIn = () => {
    setIsLoading(true);
    setLoadingText("Connecting to Google...");
    setInlineError("");
    try {
      try {
        localStorage.setItem(LAST_AUTH_METHOD_KEY, "google");
        localStorage.setItem(LEGACY_LAST_AUTH_KEY, "google");
        setLastUsedMethod("google");
      } catch (_) {}
      const targetNext = mode === "signup" ? "/?auth=signup" : "/";
      window.location.href = API_ENDPOINTS.auth.google(targetNext);
    } catch {
      setIsLoading(false);
      setInlineError("Could not connect to Google authentication.");
    }
  };

  // OTP Send
  const handleSendOtp = async (overrideMethod?: "email" | "phone" | React.MouseEvent) => {
    setInlineError("");
    setLoginOtp(""); // Reset OTP input state for sends and resends
    const activeMethod = typeof overrideMethod === "string" ? overrideMethod : authMethod;
    const isEmail = activeMethod === "email";
    let target = "";

    if (isEmail) {
      const trimmed = authEmail.trim();
      if (!trimmed) {
        setInlineError("Please enter your email address.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        setInlineError("Please enter a valid email address (e.g. name@example.com).");
        return;
      }
      target = trimmed.toLowerCase();
    } else {
      const rawPhone = authPhone.trim();
      if (!rawPhone) {
        setInlineError("Please enter your mobile phone number.");
        return;
      }
      const check = cleanAndValidatePhone(rawPhone, countryCode);
      if (!check.valid) {
        setInlineError(
          countryCode === "+91"
            ? "Please enter a valid 10-digit mobile number."
            : `Please enter a valid mobile number for ${countryCode}.`
        );
        return;
      }
      target = check.normalized;
    }

    setOtpState("sending");
    setIsLoading(true);
    setLoadingText("Sending verification code...");

    try {
      const res = isEmail
        ? await sendEmailOtp(target, mode === "signup")
        : await sendPhoneOtp(target);
      setIsLoading(false);

      if (res.success) {
        const anyRes = res as any;
        if (isEmail && anyRes.otpLength) {
          setOtpLength(anyRes.otpLength);
        } else {
          setOtpLength(6);
        }
        setOtpState("otp-entry");
        setTimeLeft(180);
        setResendCooldown(30);
        setAuthScreenDirection("forward");
        setAuthScreen("otp-verify");
        toast.success(`Verification code sent to ${isEmail ? maskEmail(target) : maskPhone(target)}`);
      } else {
        // Keep contact entry view so user can correct or choose different method
        setOtpState("contact-entry");
        setInlineError(res.error || "Failed to send verification code.");
        toast.error(res.error || "Failed to send code.");
      }
    } catch {
      setIsLoading(false);
      setOtpState("contact-entry");
      setInlineError("Network error. Please try again.");
      toast.error("Network error. Please check your internet connection.");
    }
  };

  // OTP Verify with synchronous in-flight lock & state machine protection
  const handleVerifyOtp = async (tokenToVerify?: string) => {
    if (isVerifyingOtpRef.current) return;

    const code = tokenToVerify || loginOtp;
    if (!code || code.length < otpLength) {
      setInlineError(`Please enter the complete ${otpLength}-digit verification code.`);
      return;
    }

    isVerifyingOtpRef.current = true;
    setOtpState("verifying");
    setIsLoading(true);
    setLoadingText("Verifying code...");
    setInlineError("");

    const isEmail = authMethod === "email";
    let target = isEmail ? authEmail.trim().toLowerCase() : authPhone.trim();

    if (!isEmail) {
      target = cleanAndValidatePhone(target, countryCode).normalized;
    }

    let verifySuccess = false;
    let authRes: any = null;

    try {
      authRes = isEmail
        ? await verifyEmailOtp(target, code, mode === "signup" ? "signup" : "signin")
        : await verifyPhoneOtp(target, code);

      if (authRes && authRes.success) {
        verifySuccess = true;
      } else {
        setLoginOtp(""); // Clear invalid code only
        setOtpState("otp-entry"); // Keep view stable on OTP screen
        const errMessage = authRes?.error || "Invalid or expired verification code.";
        setInlineError(errMessage);
        toast.error(errMessage);
        return;
      }
    } catch (err: any) {
      setLoginOtp("");
      setOtpState("otp-entry");
      setInlineError("Verification failed due to a server connection error. Please try again.");
      toast.error("Verification failed due to a server connection error.");
      return;
    } finally {
      if (!verifySuccess) {
        setIsLoading(false);
        isVerifyingOtpRef.current = false;
      }
    }

    // ─── Post-Verification Session Synchronization & Routing ───
    // At this stage, identity verification has succeeded 100%. Never show false OTP errors here.
    try {
      setTimeLeft(0);

      // Save persistent last used auth method immediately upon verified successful authentication
      const method = isEmail ? "email_otp" : "phone_otp";
      try {
        localStorage.setItem(LAST_AUTH_METHOD_KEY, method);
        localStorage.setItem(LEGACY_LAST_AUTH_KEY, method);
        setLastUsedMethod(method);
      } catch (_) {}

      setOtpState("authenticated");
      setVerifiedContact(target);
      setVerifiedProvider(isEmail ? "email" : "phone");
      toast.success("Identity verified successfully!");

      try {
        await refreshSession();
      } catch (_) {}

      if (mode === "signin") {
        try {
          // Authoritatively resolve registration state from backend via pg.Pool
          const statusRes = await getRegistrationStatusAction();

          if (statusRes.success && statusRes.data) {
            const { isRegistered: backendIsReg, hasDraft, accountStatus: backendStatus, onboardingCompleted: backendOnboarded, draft } = statusRes.data;

            if (!backendIsReg || hasDraft) {
              // INCOMPLETE SIGNUP DETECTED: Automatically resume registration flow
              setMode("signup");
              if (draft) {
                const targetStep = Math.max(2, Math.min(4, Number(draft.current_step) || 2)) as 1 | 2 | 3 | 4;
                if (draft.draft_data) {
                  if (draft.draft_data.role) setSelectedRole(draft.draft_data.role);
                  if (draft.draft_data.fullName) setFullName(draft.draft_data.fullName);
                  if (draft.draft_data.gender) setGender(draft.draft_data.gender);
                  if (draft.draft_data.dob) setDob(draft.draft_data.dob);
                  if (draft.draft_data.addressLine) setAddressLine(draft.draft_data.addressLine);
                  if (draft.draft_data.locality) setLocality(draft.draft_data.locality);
                  if (draft.draft_data.stateName) setStateName(draft.draft_data.stateName);
                  if (draft.draft_data.district) setDistrict(draft.draft_data.district);
                  if (draft.draft_data.pincode) setPincode(draft.draft_data.pincode);
                  if (draft.draft_data.legalState) setLegalState(draft.draft_data.legalState);
                }
                setSignupStep(targetStep);
                setShowResumePrompt(false);
                toast.success(`Welcome back! Resumed your registration at Step ${targetStep}.`);
              } else {
                setSignupStep(2);
                setShowResumePrompt(false);
                toast("Please complete your profile to continue registration.", { icon: "ℹ️" });
              }
              return;
            }

            if (backendStatus === "pending") {
              setMode("pending");
              toast.success("Registration complete. Your account is awaiting admin approval.");
              return;
            } else if (backendStatus === "rejected") {
              setMode("rejected");
              toast.error("Your registration application was rejected.");
              return;
            } else if (backendStatus === "suspended" || backendStatus === "blocked") {
              setMode("suspended");
              toast.error("Your account has been suspended or restricted.");
              return;
            } else if (backendStatus === "approved" || backendStatus === "active") {
              onClose();
              if (!backendOnboarded) {
                router.push("/onboarding");
              } else {
                router.push("/");
              }
              return;
            }
          }
        } catch (_) {}

        onClose();
        router.push("/");
      } else {
        // Sign Up: Advance to Step 2 (Personal Details)
        setSignupStep(2);
      }
    } finally {
      setIsLoading(false);
      isVerifyingOtpRef.current = false;
    }
  };

  // ─── Reusable Multi-Screen Auth Flow ──────────────────────────────────────────
  const renderAuthPanel = (flowMode: "signin" | "signup") => {
    return (
      <div className="w-full">
        <AnimatePresence mode="wait" initial={false} custom={authScreenDirection}>
          {authScreen === "method-select" && (
            <motion.div
              key="auth-screen-method-select"
              custom={authScreenDirection}
              variants={authSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full space-y-4"
            >
              <div className="text-center space-y-1 w-full">
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {flowMode === "signin" ? "Sign In to Platform" : "Identity Verification"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {flowMode === "signin"
                    ? "Select verification method to access your dashboard"
                    : "Verify any ONE identity method below to unlock registration"}
                </p>
              </div>

              {/* Google OAuth Button */}
              <div className="relative w-full pt-1">
                {lastUsedMethod === "google" && (
                  <span
                    className="absolute -top-1.5 right-2.5 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-blue-500/15 dark:bg-blue-600/25 text-blue-700 dark:text-blue-200 border border-blue-500/30 dark:border-blue-500/40 backdrop-blur-md shadow-sm pointer-events-none animate-in fade-in zoom-in-95 duration-200"
                    aria-label="Last used authentication method: Google"
                  >
                    <Clock className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Last used</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isLoading}
                  aria-busy={isLoading}
                  className="w-full py-3 px-4 bg-background/90 hover:bg-card border border-border hover:border-blue-500/40 rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-blue-500/10 flex items-center justify-center gap-2.5 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading && loadingText.includes("Google") ? (
                    <div className="flex items-center gap-2 text-blue-400">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Connecting to Google...</span>
                    </div>
                  ) : (
                    <>
                      <svg className="w-4 h-4 group-hover:scale-105 transition-transform shrink-0" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      <span className="whitespace-nowrap">
                        {flowMode === "signin" ? "Continue with Google" : "Verify with Google"}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Centered Divider "OR" */}
              <div className="relative flex items-center justify-center w-full my-3 gap-3">
                <div className="flex-1 border-t border-border/80" />
                <span className="text-[11px] font-bold uppercase text-muted-foreground tracking-wider whitespace-nowrap shrink-0">
                  OR
                </span>
                <div className="flex-1 border-t border-border/80" />
              </div>

              {/* Method Selection Buttons: Email OTP & Phone OTP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full pt-1">
                <div className="relative w-full">
                  {lastUsedMethod === "email_otp" && (
                    <span
                      className="absolute -top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-blue-500/15 dark:bg-blue-600/25 text-blue-700 dark:text-blue-200 border border-blue-500/30 dark:border-blue-500/40 backdrop-blur-md shadow-sm pointer-events-none animate-in fade-in zoom-in-95 duration-200"
                      aria-label="Last used authentication method: Email OTP"
                    >
                      <Clock className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Last used</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => emailToggleRef.current?.startAnimation?.()}
                    onMouseLeave={() => emailToggleRef.current?.stopAnimation?.()}
                    onClick={() => {
                      setAuthMethod("email");
                      setAuthScreenDirection("forward");
                      setAuthScreen("email-entry");
                      setInlineError("");
                    }}
                    className="w-full p-3 bg-background/60 hover:bg-card border border-border hover:border-blue-500/40 rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all flex items-center justify-center gap-2 group cursor-pointer shadow-sm hover:shadow"
                  >
                    <MailIcon ref={emailToggleRef} size={16} className="text-blue-500 dark:text-blue-400 shrink-0" />
                    <span>{flowMode === "signin" ? "Email OTP" : "Email Verification"}</span>
                  </button>
                </div>

                <div className="relative w-full">
                  {lastUsedMethod === "phone_otp" && (
                    <span
                      className="absolute -top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-blue-500/15 dark:bg-blue-600/25 text-blue-700 dark:text-blue-200 border border-blue-500/30 dark:border-blue-500/40 backdrop-blur-md shadow-sm pointer-events-none animate-in fade-in zoom-in-95 duration-200"
                      aria-label="Last used authentication method: Phone OTP"
                    >
                      <Clock className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Last used</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => phoneToggleRef.current?.startAnimation?.()}
                    onMouseLeave={() => phoneToggleRef.current?.stopAnimation?.()}
                    onClick={() => {
                      setAuthMethod("phone");
                      setAuthScreenDirection("forward");
                      setAuthScreen("phone-entry");
                      setInlineError("");
                    }}
                    className="w-full p-3 bg-background/60 hover:bg-card border border-border hover:border-blue-500/40 rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all flex items-center justify-center gap-2 group cursor-pointer shadow-sm hover:shadow"
                  >
                    <PhoneIcon ref={phoneToggleRef} size={16} className="text-indigo-400 shrink-0" />
                    <span>{flowMode === "signin" ? "Phone OTP" : "Phone Verification"}</span>
                  </button>
                </div>
              </div>

              {/* Switch Mode Footer */}
              <div className="text-center text-xs text-muted-foreground pt-3 border-t border-border/40">
                {flowMode === "signin" ? (
                  <>
                    Don&apos;t have an account?{" "}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode("signup")}
                      className="text-blue-400 font-semibold hover:underline cursor-pointer"
                    >
                      Apply for Sign Up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{" "}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode("signin")}
                      className="text-blue-400 font-semibold hover:underline cursor-pointer"
                    >
                      Sign In to Platform
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          )}

          {authScreen === "email-entry" && (
            <motion.div
              key="auth-screen-email-entry"
              custom={authScreenDirection}
              variants={authSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full space-y-4"
            >
              {/* Back to Method Select button */}
              <div className="flex items-center justify-between w-full">
                <button
                  type="button"
                  onClick={() => {
                    setAuthScreenDirection("back");
                    setAuthScreen("method-select");
                    setInlineError("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer py-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to options</span>
                </button>
                <span className="text-[10px] uppercase font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-full">
                  Email Verification
                </span>
              </div>

              <div className="text-left space-y-1 w-full">
                <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {flowMode === "signin" ? "Continue with Email" : "Verify with Email"}
                </h4>
                <p className="text-xs text-muted-foreground">
                  We will send a 6-digit verification code to your email address to confirm your identity.
                </p>
              </div>

              <div className="space-y-3 w-full pt-1">
                <div className="relative">
                  <input
                    type="email"
                    value={authEmail}
                    onChange={(e) => {
                      setAuthEmail(e.target.value);
                      setInlineError("");
                    }}
                    onKeyDown={(e) => e.key === "Enter" && !isLoading && handleSendOtp("email")}
                    disabled={isLoading}
                    autoFocus
                    autoComplete="email"
                    placeholder="Enter your email address"
                    className="w-full pl-9 pr-3.5 py-2.5 bg-background/60 border border-border rounded-xl text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed h-[48px] shadow-sm transition-all"
                  />
                  <MailLucide className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <button
                  type="button"
                  onClick={() => handleSendOtp("email")}
                  disabled={isLoading || !authEmail.trim()}
                  aria-busy={isLoading}
                  className="w-full h-[48px] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending verification code...</span>
                    </>
                  ) : (
                    "Send OTP"
                  )}
                </button>
              </div>

              {inlineError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-center gap-2 w-full animate-in fade-in duration-150">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{inlineError}</span>
                </div>
              )}
            </motion.div>
          )}

          {authScreen === "phone-entry" && (
            <motion.div
              key="auth-screen-phone-entry"
              custom={authScreenDirection}
              variants={authSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full space-y-4"
            >
              {/* Back to Method Select button */}
              <div className="flex items-center justify-between w-full">
                <button
                  type="button"
                  onClick={() => {
                    setAuthScreenDirection("back");
                    setAuthScreen("method-select");
                    setInlineError("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer py-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to options</span>
                </button>
                <span className="text-[10px] uppercase font-bold text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded-full">
                  Phone Verification
                </span>
              </div>

              <div className="text-left space-y-1 w-full">
                <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {flowMode === "signin" ? "Continue with Phone" : "Verify with Phone"}
                </h4>
                <p className="text-xs text-muted-foreground">
                  We will send a 6-digit verification code via SMS to your mobile number.
                </p>
              </div>

              <div className="space-y-3 w-full pt-1">
                <div className="flex items-center gap-2 w-full">
                  {/* Country Calling Code Selector */}
                  <div className="relative shrink-0">
                    <select
                      value={countryCode}
                      onChange={(e) => {
                        setCountryCode(e.target.value);
                        setInlineError("");
                      }}
                      disabled={isLoading}
                      aria-label="Country calling code"
                      className="h-[48px] px-2.5 bg-background/80 hover:bg-background border border-border rounded-xl text-xs font-semibold text-foreground focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 cursor-pointer appearance-none pr-6 shadow-sm transition-all"
                    >
                      {COUNTRY_CALLING_CODES.map((c) => (
                        <option key={c.code} value={c.code} className="bg-slate-900 text-white">
                          {c.flag} {c.code}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3 h-3 text-muted-foreground absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  {/* Phone Number Input */}
                  <div className="relative flex-1">
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={authPhone}
                      onChange={(e) => {
                        const cleaned = e.target.value.replace(/[^\d\s]/g, "");
                        setAuthPhone(cleaned);
                        setInlineError("");
                      }}
                      onKeyDown={(e) => e.key === "Enter" && !isLoading && handleSendOtp("phone")}
                      disabled={isLoading}
                      autoFocus
                      autoComplete="tel"
                      placeholder={countryCode === "+91" ? "10-digit mobile number" : "Mobile number"}
                      className="w-full pl-9 pr-3.5 py-2.5 bg-background/60 border border-border rounded-xl text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-50 h-[48px] shadow-sm transition-all"
                    />
                    <PhoneLucide className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSendOtp("phone")}
                  disabled={isLoading || authPhone.trim().replace(/\D/g, "").length < 6}
                  aria-busy={isLoading}
                  className="w-full h-[48px] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending SMS code...</span>
                    </>
                  ) : (
                    "Send OTP"
                  )}
                </button>
              </div>

              {inlineError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-center gap-2 w-full animate-in fade-in duration-150">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{inlineError}</span>
                </div>
              )}
            </motion.div>
          )}

          {authScreen === "otp-verify" && (
            <motion.div
              key="auth-screen-otp-verify"
              custom={authScreenDirection}
              variants={authSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="w-full space-y-4"
            >
              {/* Back button to return to editing contact */}
              <div className="flex items-center justify-between w-full">
                <button
                  type="button"
                  onClick={() => {
                    setAuthScreenDirection("back");
                    setAuthScreen(authMethod === "email" ? "email-entry" : "phone-entry");
                    setLoginOtp("");
                    setInlineError("");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer py-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Edit {authMethod === "email" ? "email" : "phone"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAuthScreenDirection("back");
                    setAuthScreen(authMethod === "email" ? "email-entry" : "phone-entry");
                    setLoginOtp("");
                    setInlineError("");
                  }}
                  className="text-xs text-blue-400 hover:underline cursor-pointer font-medium"
                >
                  Change {authMethod === "email" ? "email" : "phone"}
                </button>
              </div>

              <div className="text-center space-y-1 w-full">
                <h4 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {authMethod === "email" ? "Verify your email" : "Verify your phone"}
                </h4>
                <p className="text-xs text-muted-foreground">
                  Enter the 6-digit verification code we sent to
                </p>
                <p className="text-xs font-semibold text-blue-400 font-mono tracking-wide">
                  {authMethod === "email"
                    ? maskEmail(authEmail)
                    : maskPhone(cleanAndValidatePhone(authPhone, countryCode).normalized)}
                </p>
              </div>

              <div className="flex justify-center my-3">
                <InputOTP
                  autoFocus
                  maxLength={otpLength}
                  pattern={REGEXP_ONLY_DIGITS}
                  value={loginOtp}
                  disabled={isLoading || otpState === "verifying"}
                  onChange={(val) => {
                    setLoginOtp(val);
                    if (val.length === otpLength && !isVerifyingOtpRef.current && otpState !== "verifying" && !isLoading) {
                      handleVerifyOtp(val);
                    }
                  }}
                >
                  <InputOTPGroup className="gap-2">
                    {Array.from({ length: otpLength }).map((_, idx) => (
                      <InputOTPSlot
                        key={idx}
                        index={idx}
                        className="w-9 sm:w-10 h-11 text-base bg-background/80 border-border font-semibold"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isVerifyingOtpRef.current && otpState !== "verifying" && !isLoading) {
                    handleVerifyOtp();
                  }
                }}
                disabled={isLoading || otpState === "verifying" || loginOtp.length < otpLength}
                aria-busy={isLoading}
                className="w-full h-[48px] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying code...</span>
                  </>
                ) : (
                  "Verify & Continue"
                )}
              </button>

              {/* Countdown and Resend Section */}
              <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthScreenDirection("back");
                    setAuthScreen(authMethod === "email" ? "email-entry" : "phone-entry");
                    setLoginOtp("");
                    setInlineError("");
                  }}
                  className="text-blue-400 hover:underline cursor-pointer"
                >
                  {authMethod === "email" ? "Change email" : "Change phone number"}
                </button>

                <span>
                  {resendCooldown > 0 ? (
                    <span className="text-muted-foreground font-mono">
                      Resend code in {formatCountdown(resendCooldown)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendOtp()}
                      disabled={isLoading}
                      className="text-blue-400 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Resend OTP
                    </button>
                  )}
                </span>
              </div>

              {inlineError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-center gap-2 w-full animate-in fade-in duration-150">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{inlineError}</span>
                </div>
              )}

              <div className="text-center text-[11px] text-muted-foreground pt-3 border-t border-border/40">
                Didn&apos;t receive the code? Check spam or verify your {authMethod === "email" ? "email address" : "mobile number"},{" "}
                {flowMode === "signin" ? (
                  <>
                    or{" "}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode("signup")}
                      className="text-blue-400 font-semibold hover:underline cursor-pointer"
                    >
                      Apply for Sign Up
                    </button>
                    .
                  </>
                ) : (
                  "or choose a different verification method."
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  // Accept Legal Document Overlay Handler
  const handleAcceptLegalDocument = (docType: LegalModalType) => {
    const updated = { ...legalState };
    if (docType === "terms") {
      updated.terms = { opened: true, accepted: true };
    } else if (docType === "privacy") {
      updated.privacy = { opened: true, accepted: true };
    } else if (docType === "refund") {
      updated.refund = { opened: true, accepted: true };
    }
    setLegalState(updated);
    setActiveLegalModal("none");
    toast.success("Policy reviewed and accepted!");

    saveRegistrationDraft(4, {
      role: selectedRole,
      fullName: fullName.trim(),
      gender,
      dob,
      addressLine,
      locality,
      stateName,
      district,
      pincode,
      legalState: updated,
    });
  };

  // Final Account Creation Handler
  const handleFinalCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSubmittingRef.current || isLoading) return;

    if (!fullName.trim()) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!gender) {
      toast.error("Please select your gender.");
      return;
    }
    if (!addressLine.trim() || !district.trim() || !pincode.trim()) {
      toast.error("Please fill in your street address, district, and PIN code.");
      return;
    }
    if (pincode.trim().length !== 6 || !/^\d{6}$/.test(pincode.trim())) {
      toast.error("Please enter a valid 6-digit PIN code.");
      return;
    }
    if (!legalState.terms.accepted || !legalState.privacy.accepted || !legalState.refund.accepted) {
      toast.error("Please review and accept all required legal policies before submitting your application.");
      return;
    }

    isSubmittingRef.current = true;
    setIsLoading(true);
    setLoadingText("Submitting your application...");
    const toastId = toast.loading("Submitting registration application...");

    try {
      const res = await upsertUserProfile({
        role: selectedRole,
        fullName: fullName.trim(),
        gender,
        dob,
        address: {
          addressLine: addressLine.trim(),
          locality: locality.trim(),
          state: stateName,
          district: district.trim(),
          pincode: pincode.trim(),
        },
        agreedToTerms: true,
        agreedToPrivacy: true,
        agreedToRefund: true,
      });

      if (res.success) {
        await refreshSession();
        toast.success("Registration submitted! Pending administrator approval.", { id: toastId });
        setFullName("");
        setGender("");
        setDob("");
        setAddressLine("");
        setLocality("");
        setStateName("Delhi NCR");
        setDistrict("");
        setPincode("");
        setLegalState({
          terms: { opened: false, accepted: false },
          privacy: { opened: false, accepted: false },
          refund: { opened: false, accepted: false },
        });
        setSignupStep(1);
        setMode("pending");
      } else {
        toast.error(res.error || "Failed to submit application.", { id: toastId });
      }
    } catch (err: any) {
      logger.error("[handleFinalCreateAccount] Submission error");
      toast.error(err.message || "Failed to submit application. Please try again.", { id: toastId });
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleCancelRegistration = async () => {
    await logout();
    setVerifiedContact("");
    setVerifiedProvider("none");
    setSignupStep(1);
    setOtpState("contact-entry");
    toast.success("Registration flow exited.");
  };

  const handleSignOut = async () => {
    setIsLoading(true);
    setLoadingText("Signing out...");
    const res = await logout();
    setIsLoading(false);
    if (res.success) {
      setVerifiedContact("");
      setVerifiedProvider("none");
      setSignupStep(1);
      setOtpState("contact-entry");
      setLoginEmail("");
      setLoginPhone("");
      setLoginOtp("");
      setSignupEmail("");
      setSignupPhone("");
      setFullName("");
      setGender("");
      setDob("");
      setAddressLine("");
      setLocality("");
      setStateName("Delhi NCR");
      setDistrict("");
      setPincode("");
      setLegalState({
        terms: { opened: false, accepted: false },
        privacy: { opened: false, accepted: false },
        refund: { opened: false, accepted: false },
      });
      setShowResumePrompt(false);
      setMode("signin");
      onClose();
      toast.success("You have been signed out successfully.");
    } else {
      toast.error(res.error || "Failed to sign out.");
    }
  };

  const activeSlide = CAROUSEL_SLIDES[currentSlide];

  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-0 sm:p-4 md:p-6 bg-background/80 dark:bg-background/85 backdrop-blur-md transition-opacity overflow-hidden">
      
      {/* Main Modal Box Container (Full-screen application sheet on mobile < 768px, stationary rounded glass shell on desktop >= 1024px) */}
      <div className="relative w-full h-full sm:h-auto max-h-[100dvh] sm:max-h-[calc(100dvh-28px)] max-w-full sm:max-w-md lg:max-w-5xl flex flex-col lg:flex-row rounded-none sm:rounded-3xl bg-card border-0 sm:border border-border/90 shadow-2xl text-foreground backdrop-blur-2xl z-[9991]">
        
        {/* Close Button — Liquid Glass Perfect Circle */}
        <button
          onClick={onClose}
          onMouseEnter={() => closeIconRef.current?.startAnimation()}
          onMouseLeave={() => closeIconRef.current?.stopAnimation()}
          className="absolute top-3.5 right-3.5 sm:-top-4 sm:-right-4 z-[9999] w-9 h-9 sm:w-10 sm:h-10 aspect-square rounded-full bg-card/95 hover:bg-muted backdrop-blur-xl border border-border/80 shadow-2xl items-center justify-center text-foreground hover:text-foreground dark:hover:text-white hover:border-slate-500 transition-all duration-200 hover:scale-105 active:scale-95 group cursor-pointer shrink-0 hidden lg:flex"
          aria-label="Close authentication dialog"
        >
          <XIcon ref={closeIconRef} size={18} className="group-hover:rotate-90 transition-transform duration-300" />
        </button>

        {/* ─── LEFT BRANDING PANEL (Desktop Only, hidden on mobile/tablet) ─── */}
        <div 
          className="w-full lg:w-5/12 bg-gradient-to-br from-indigo-50 via-white to-purple-50 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950/60 p-6 sm:p-8 flex-col justify-between border-b lg:border-b-0 lg:border-r border-border/80 relative overflow-hidden shrink-0 hidden lg:flex"
          onMouseEnter={() => setIsCarouselPaused(true)}
          onMouseLeave={() => setIsCarouselPaused(false)}
        >
          {/* Ambient Blur Circle Elements */}
          <div className="absolute top-0 right-0 -mt-12 -mr-12 w-56 h-56 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -mb-12 -ml-12 w-56 h-56 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-5">
            {/* Header Brand */}
            <div className="flex items-center gap-2.5">
              <ShortLogo className="w-9 h-9 shadow-lg shadow-blue-500/20" />
              <span className="font-bold text-xl text-slate-900 dark:text-white tracking-tight">
                Prefix <span className="text-blue-600 dark:text-blue-400">4</span> Mock
              </span>
            </div>

            {/* Title & Mode Description */}
            <div className="space-y-1.5 pt-1">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {mode === "signin" ? "Welcome Back" : "Apply for Access"}
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-xs">
                {mode === "signin"
                  ? "Sign in to access your personalized mock tests, performance analytics, and practice history."
                  : "Join Prefix 4 Mock to practice competitive mock exams, analyze subject strengths, or author expert content."}
              </p>
            </div>

            {/* ─── FEATURE CAROUSEL ─── */}
            <div className="relative pt-3">
              <div className="relative rounded-2xl overflow-hidden border border-border/80 bg-background/60 shadow-xl group">
                {/* Background Image with Gradient Overlay */}
                <div className="relative h-40 w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeSlide.imageUrl}
                    alt={activeSlide.title}
                    className="w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
                </div>

                {/* Carousel Card Content */}
                <div className="absolute inset-0 p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-md border border-blue-500/20">
                      {activeSlide.badge}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCurrentSlide((prev) => (prev === 0 ? CAROUSEL_SLIDES.length - 1 : prev - 1))}
                        className="p-1 rounded-lg bg-card/60 hover:bg-card text-muted-foreground hover:text-white transition-colors"
                      >
                        <ChevronLeftIcon className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentSlide((prev) => (prev + 1) % CAROUSEL_SLIDES.length)}
                        className="p-1 rounded-lg bg-card/60 hover:bg-card text-muted-foreground hover:text-white transition-colors"
                      >
                        <ChevronRightIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <activeSlide.icon className="w-4 h-4 text-blue-400" />
                      {activeSlide.title}
                    </h3>
                    <p className="text-[11px] text-slate-350 line-clamp-2 leading-relaxed">
                      {activeSlide.subtitle}
                    </p>
                  </div>
                </div>

                {/* Carousel Pagination Dots */}
                <div className="flex items-center justify-center gap-1.5 pb-2.5 pt-1 bg-background/90">
                  {CAROUSEL_SLIDES.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setCurrentSlide(idx)}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        currentSlide === idx ? "w-5 bg-blue-500" : "w-1.5 bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-500"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Mode Switcher Footer with Ghost Pill Button CTA (No Underline) */}
          <div className="relative z-10 pt-5 mt-5 border-t border-border/60 text-xs text-muted-foreground flex items-center justify-between gap-2 flex-wrap">
            <span>{mode === "signin" ? "New to Prefix 4 Mock?" : "Already registered?"}</span>
            <button
              type="button"
              onClick={() => handleSwitchMode(mode === "signin" ? "signup" : "signin")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-400 font-semibold text-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 group cursor-pointer"
            >
              <span>{mode === "signin" ? "Apply for Sign Up" : "Sign In"}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>

        {/* ─── RIGHT CONTENT AREA (Sign In / Sign Up Forms) ─── */}
        <div className="w-full lg:w-7/12 flex flex-col relative bg-card overflow-hidden h-full sm:max-h-[calc(100dvh-28px)] min-h-0">
          
          {/* Mobile/Tablet Sticky Top Bar */}
          <div className="flex lg:hidden items-center justify-between px-5 sm:px-8 py-3 border-b border-border/80 bg-card/95 backdrop-blur-md sticky top-0 z-20 h-[56px] sm:h-[68px] shrink-0">
            <div className="flex items-center gap-2">
              <ShortLogo className="w-6 h-6 sm:w-7 sm:h-7 shadow-md shadow-blue-500/20" />
              <span className="font-bold text-sm sm:text-base text-slate-900 dark:text-white tracking-tight">
                Prefix <span className="text-blue-600 dark:text-blue-400">4</span> Mock
              </span>
            </div>
            <button
              onClick={onClose}
              className="w-11 h-11 rounded-full hover:bg-muted flex items-center justify-center text-foreground dark:hover:text-white transition-colors cursor-pointer"
              aria-label="Close authentication dialog"
            >
              <XIcon size={20} />
            </button>
          </div>

          {/* Stable intermediate flex wrapper that constrains Framer Motion views to prevent vertical clipping */}
          <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
            {/* Framer Motion Viewport Container for Directional Horizontal Slide */}
            <AnimatePresence mode="wait" custom={slideDirection}>
            {user && isRegistered && mode === "pending" ? (
              <motion.div
                key="pending-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.32 }}
                className="flex-1 flex flex-col p-5 sm:p-8 overflow-y-auto overscroll-contain min-h-0 custom-scrollbar pb-10"
              >
                <div className="flex flex-col items-center max-w-md w-full mx-auto text-center pt-6 sm:pt-10 space-y-6">
                  {/* Premium animated verification badge */}
                  <div className="relative">
                    <motion.div
                      animate={{ scale: [1, 1.06, 1] }}
                      transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 bg-amber-500/10 rounded-full blur-xl"
                    />
                    <motion.div
                      initial={{ scale: 0.8, rotate: -10 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: "spring", stiffness: 120, damping: 12 }}
                      className="relative w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/10"
                    >
                      <Shield className="w-8 h-8 animate-pulse" />
                    </motion.div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-blue-400 uppercase tracking-widest">
                      Identity Verified
                    </div>
                    <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                      Pending Admin Approval
                    </h3>
                  </div>

                  <p className="text-xs text-foreground leading-relaxed max-w-sm">
                    Your registration has been successfully submitted and is currently being reviewed by our administrator.
                  </p>

                  {/* Checklist indicators */}
                  <div className="w-full max-w-xs bg-background/40 border border-border/80 rounded-2xl p-4 space-y-3.5 text-left">
                    <div className="flex items-center gap-3 text-xs text-foreground">
                      <div className="w-5 h-5 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-medium">Registration Submitted</span>
                    </div>
                    
                    <div className="flex items-center gap-3 text-xs text-foreground">
                      <div className="w-5 h-5 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </div>
                      <span className="font-medium">Identity Verified</span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-foreground animate-pulse">
                      <div className="w-5 h-5 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      </div>
                      <span className="font-semibold text-amber-400">Awaiting Admin Approval</span>
                    </div>
                  </div>

                  <div className="w-full space-y-3 pt-4">
                    <button
                      type="button"
                      onClick={async () => {
                        setIsLoading(true);
                        setLoadingText("Checking status...");
                        await refreshSession();
                        setIsLoading(false);
                        
                        if (user) {
                          const status = accountStatus;
                          if (status === "approved" || status === "active") {
                            toast.success("Congratulations! Your account has been approved.");
                            onClose();
                            
                            if (!onboardingCompleted) {
                              router.push("/onboarding");
                            } else {
                              router.push("/");
                            }
                          } else {
                            toast.success("Your account is still awaiting admin approval.");
                          }
                        }
                      }}
                      disabled={isLoading}
                      className="w-full h-[48px] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isLoading && loadingText.includes("status") ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Check Status"
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full h-[48px] bg-background/60 hover:bg-card border border-border rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-muted-foreground" />
                      Sign Out
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : user && isRegistered && mode === "rejected" ? (
              <motion.div
                key="rejected-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.32 }}
                className="flex-1 flex flex-col p-5 sm:p-8 overflow-y-auto overscroll-contain min-h-0 custom-scrollbar pb-10"
              >
                <div className="flex flex-col items-center max-w-md w-full mx-auto text-center pt-8 sm:pt-16 space-y-6">
                  <div className="w-16 h-16 bg-red-500/10 border border-red-500/20 rounded-full flex items-center justify-center text-red-400 shadow-lg shadow-red-500/5">
                    <AlertTriangle className="w-8 h-8 animate-bounce" />
                  </div>
                  
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">Application Rejected</h3>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 font-semibold text-[10px] uppercase tracking-wider">
                      Access Denied
                    </div>
                  </div>

                  <p className="text-xs text-foreground leading-relaxed max-w-sm">
                    Unfortunately, your registration application has been rejected by the administrator. 
                    Please contact support if you believe this is an error.
                  </p>

                  <div className="w-full space-y-3 pt-4">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full h-[48px] bg-red-600 hover:bg-red-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>

                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full h-[48px] bg-background/60 hover:bg-card border border-border rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : user && isRegistered && (mode === "suspended" || mode === "blocked") ? (
              <motion.div
                key="suspended-view"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.32 }}
                className="flex-1 flex flex-col p-5 sm:p-8 overflow-y-auto overscroll-contain min-h-0 custom-scrollbar pb-10"
              >
                <div className="flex flex-col items-center max-w-md w-full mx-auto text-center pt-8 sm:pt-16 space-y-6">
                  <div className="w-16 h-16 bg-yellow-500/10 border border-yellow-500/20 rounded-full flex items-center justify-center text-yellow-400 shadow-lg shadow-yellow-500/5">
                    <Lock className="w-8 h-8 animate-pulse" />
                  </div>
                  
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">Account Restricted</h3>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 font-semibold text-[10px] uppercase tracking-wider">
                      Suspended / Blocked
                    </div>
                  </div>

                  <p className="text-xs text-foreground leading-relaxed max-w-sm">
                    Your account has been suspended or blocked due to policy violations. 
                    Please contact our support team for further details.
                  </p>

                  <div className="w-full space-y-3 pt-4">
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full h-[48px] bg-yellow-600 hover:bg-yellow-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>

                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full h-[48px] bg-background/60 hover:bg-card border border-border rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : mode === "signin" ? (
              <motion.div
                key="login-view"
                custom={slideDirection}
                variants={pageVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 flex flex-col p-5 sm:p-8 overflow-y-auto overscroll-contain min-h-0 custom-scrollbar pb-10"
              >
                <div className="flex flex-col items-center max-w-md w-full mx-auto text-left pt-2 sm:pt-6 space-y-4">
                  {renderAuthPanel("signin")}
                </div>


              </motion.div>
            ) : (
              <motion.div
                key="signup-view"
                custom={slideDirection}
                variants={pageVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 flex flex-col min-h-0 overflow-hidden"
              >
                {/* Fixed Top Header Block */}
                <div className="shrink-0 p-4 sm:p-6 pb-3 space-y-3 border-b border-border/80 bg-card/95 z-10">


                  {/* Role Switcher Segmented Control */}
                  <div 
                    role="tablist"
                    aria-label="Registration Role Selector"
                    className="relative flex bg-background/90 p-1.5 rounded-2xl border border-border/80 shadow-inner w-full overflow-x-auto no-scrollbar scroll-smooth"
                  >
                    {(["student", "aspirant", "expert"] as const).map((roleKey) => {
                      const isSelected = selectedRole === roleKey;
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setSelectedRole(roleKey)}
                          className={`relative z-10 flex-1 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-1 sm:gap-1.5 cursor-pointer ${
                            isSelected ? "text-white" : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {isSelected && (
                            <motion.div
                              layoutId="activeRoleTab"
                              className="absolute inset-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 rounded-xl shadow-lg shadow-indigo-500/20"
                              transition={{ type: "spring", stiffness: 450, damping: 32 }}
                            />
                          )}
                          <span className="relative z-10 flex items-center gap-1 sm:gap-1.5">
                            {roleKey === "student" && (
                              <GraduationCap className={`w-3.5 h-3.5 sm:w-4 sm:h-4 hidden min-[360px]:inline-block transition-all duration-200 ${isSelected ? "scale-105 opacity-100 text-white" : "scale-95 opacity-75 text-muted-foreground"}`} />
                            )}
                            {roleKey === "aspirant" && (
                              <Target className={`w-3.5 h-3.5 sm:w-4 sm:h-4 hidden min-[360px]:inline-block transition-all duration-200 ${isSelected ? "scale-105 opacity-100 text-indigo-300" : "scale-95 opacity-75 text-muted-foreground"}`} />
                            )}
                            {roleKey === "expert" && (
                              <Briefcase className={`w-3.5 h-3.5 sm:w-4 sm:h-4 hidden min-[360px]:inline-block transition-all duration-200 ${isSelected ? "scale-105 opacity-100 text-purple-300" : "scale-95 opacity-75 text-muted-foreground"}`} />
                            )}
                            {roleKey.charAt(0).toUpperCase() + roleKey.slice(1)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Header Bar with Step Title & Verified Badge Menu */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Registration
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/20">
                        Step {signupStep} of 4
                      </span>
                      {signupStep > 1 && (
                        <div className="flex items-center text-[10px] ml-1">
                          {draftSaveStatus === "saving" && (
                            <span className="text-slate-400 flex items-center gap-1 animate-pulse">
                              <Loader2 className="w-3 h-3 animate-spin text-blue-400" />
                              <span className="hidden sm:inline">Saving...</span>
                            </span>
                          )}
                          {draftSaveStatus === "saved" && (
                            <span className="text-emerald-400 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span className="hidden sm:inline">Saved</span>
                            </span>
                          )}
                          {draftSaveStatus === "error" && (
                            <span className="text-rose-400 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              <span className="hidden sm:inline">Offline</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Verified Identity Badge Dropdown with Official Google G SVG + Real Avatar */}
                    {verifiedProvider !== "none" && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setIsHeaderMenuOpen(!isHeaderMenuOpen)}
                          className="flex items-center gap-1.5 sm:gap-2 bg-background border border-border hover:border-border px-2.5 py-1 rounded-xl transition-all text-xs cursor-pointer"
                        >
                          {verifiedProvider === "google" && (
                            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                            </svg>
                          )}
                          {isAvatarLoading ? (
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-slate-800 animate-pulse shrink-0 border border-border/60" />
                          ) : avatarUrl && !isAvatarError ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={avatarUrl}
                              alt={fullName || verifiedContact}
                              className="w-6 h-6 sm:w-7 sm:h-7 rounded-full object-cover border border-border/60 shadow-sm shrink-0"
                              onError={() => setIsAvatarError(true)}
                            />
                          ) : (
                            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-sm shrink-0 border border-blue-400/30">
                              {(fullName || verifiedContact || "U").charAt(0).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-foreground max-w-[90px] sm:max-w-[130px] truncate text-[11px] sm:text-xs">
                            {verifiedContact}
                          </span>
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                        </button>

                        {/* Dropdown Menu */}
                        {isHeaderMenuOpen && (
                          <div className="absolute right-0 mt-2 w-48 bg-background border border-border rounded-2xl shadow-xl z-40 py-1 text-xs">
                            <a
                              href="/help-and-support"
                              target="_blank"
                              rel="noreferrer"
                              onClick={() => setIsHeaderMenuOpen(false)}
                              className="w-full px-3 py-2 text-left hover:bg-card text-foreground flex items-center gap-2 cursor-pointer"
                            >
                              <HelpCircle className="w-3.5 h-3.5 text-blue-400" />
                              Help & Support
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                toast("Issue reported to security team.");
                                setIsHeaderMenuOpen(false);
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-card text-foreground flex items-center gap-2 cursor-pointer"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                              Report Issue
                            </button>
                            <div className="border-t border-border my-1" />
                            <button
                              type="button"
                              onClick={() => {
                                setIsHeaderMenuOpen(false);
                                handleCancelRegistration();
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-card text-red-400 flex items-center gap-2 cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              Exit Flow
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Wizard Progress Line Indicator */}
                  <div className="space-y-1">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((s) => (
                        <div
                          key={s}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            signupStep >= s
                              ? "bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"
                              : "bg-slate-800"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex justify-between text-[10px] font-medium text-muted-foreground px-0.5">
                      <span className={signupStep >= 1 ? "text-blue-400 font-bold" : ""}>1. Auth</span>
                      <span className={signupStep >= 2 ? "text-blue-400 font-bold" : ""}>2. Personal</span>
                      <span className={signupStep >= 3 ? "text-blue-400 font-bold" : ""}>3. Address</span>
                      <span className={signupStep >= 4 ? "text-blue-400 font-bold" : ""}>4. Legal</span>
                    </div>
                  </div>
                </div>

                {/* Internal Scrollable Form Content */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-3.5 pb-20 sm:pb-6 min-h-0 custom-scrollbar space-y-4">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={showResumePrompt ? "resume-prompt" : `step-${signupStep}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      {showResumePrompt ? (
                        <div className="space-y-6 pt-2 text-center flex flex-col items-center">
                          <div className="w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                            <Sparkles className="w-8 h-8" />
                          </div>

                          <div className="space-y-2">
                            <h4 className="text-lg font-bold text-slate-900 dark:text-white">Continue your registration</h4>
                            <p className="text-xs text-muted-foreground leading-relaxed px-4">
                              You have an incomplete registration. Continue where you left off or start over with a fresh application.
                            </p>
                          </div>

                          <div className="flex flex-col gap-3 w-full pt-4 max-w-xs mx-auto">
                            <button
                              type="button"
                              onClick={async () => {
                                await loadDraft();
                                setShowResumePrompt(false);
                              }}
                              className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 group cursor-pointer"
                            >
                              Continue Registration
                              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const toastId = toast.loading("Clearing draft...");
                                const res = await deleteRegistrationDraft();
                                toast.dismiss(toastId);
                                if (res.success) {
                                  setFullName("");
                                  setGender("");
                                  setDob("");
                                  setAddressLine("");
                                  setLocality("");
                                  setStateName("Delhi NCR");
                                  setDistrict("");
                                  setPincode("");
                                  setLegalState({
                                    terms: { opened: false, accepted: false },
                                    privacy: { opened: false, accepted: false },
                                    refund: { opened: false, accepted: false },
                                  });
                                  setSignupStep(2);
                                  setShowResumePrompt(false);
                                  toast.success("Draft cleared. Starting a new registration.");
                                } else {
                                  toast.error(res.error || "Failed to clear draft.");
                                }
                              }}
                              className="w-full py-2.5 bg-background hover:bg-card border border-border hover:border-border text-foreground dark:hover:text-white font-semibold text-xs sm:text-sm rounded-xl transition-all cursor-pointer"
                            >
                              Start Over
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {signupStep === 1 && (
                            <div className="space-y-4 pt-1 max-w-md w-full mx-auto">
                              {renderAuthPanel("signup")}
                            </div>
                          )}

                      {/* STEP 2: PERSONAL INFORMATION */}
                      {signupStep === 2 && (
                        <div className="space-y-4 pt-1">
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">Step 2: Personal Details</h4>
                            <p className="text-xs text-muted-foreground">Provide your personal details for registration application.</p>
                          </div>

                          {/* Read-Only Verified Contact Container */}
                          <VerifiedInput
                            label="Verified Identity"
                            value={verifiedContact}
                            provider={verifiedProvider as any}
                            avatarUrl={avatarUrl}
                            fullName={fullName}
                            badgeText="Verified"
                          />

                          {/* Full Name Field */}
                          <PremiumInput
                            label="Full Name"
                            required
                            icon={UserRound}
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Enter your full name"
                          />

                          {/* Animated Viewport-Aware Gender Dropdown & Date of Birth */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1.5 relative">
                              <label className="block text-[11px] font-semibold text-foreground uppercase tracking-wider">
                                Gender <span className="text-rose-400 font-bold ml-1">*</span>
                              </label>
                              <button
                                ref={genderTriggerRef}
                                type="button"
                                onClick={() => setIsGenderDropdownOpen(!isGenderDropdownOpen)}
                                className="w-full h-[48px] sm:h-[52px] px-3.5 bg-background/70 border border-border/90 hover:border-border/90 rounded-xl text-xs sm:text-sm font-medium text-foreground flex items-center justify-between transition-all duration-200 cursor-pointer shadow-inner focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/80"
                              >
                                <span className="flex items-center gap-2.5">
                                  <UserRound className="w-4 h-4 sm:w-[18px] sm:h-[18px] text-muted-foreground shrink-0" />
                                  {gender ? (
                                    <span className="text-foreground">
                                      {GENDER_OPTIONS.find((g) => g.value === gender)?.label}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground font-normal">Select Gender</span>
                                  )}
                                </span>
                                <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${isGenderDropdownOpen ? "rotate-180" : ""}`} />
                              </button>

                              {/* Viewport-Aware React Portal Gender Popover */}
                              <GenderDropdownPortal
                                isOpen={isGenderDropdownOpen}
                                onClose={() => setIsGenderDropdownOpen(false)}
                                triggerRef={genderTriggerRef}
                                selectedGender={gender}
                                onSelect={(val) => setGender(val)}
                              />
                            </div>

                            <PremiumInput
                              label="Date of Birth"
                              type="date"
                              icon={CalendarLucide}
                              value={dob}
                              max={new Date().toISOString().split("T")[0]}
                              onChange={(e) => setDob(e.target.value)}
                            />
                          </div>

                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!fullName.trim()) {
                                  toast.error("Please enter your full name.");
                                  return;
                                }
                                if (!gender) {
                                  toast.error("Please select your gender.");
                                  return;
                                }
                                if (dob) {
                                  const today = new Date().toISOString().split("T")[0];
                                  if (dob > today) {
                                    toast.error("Date of birth cannot be in the future.");
                                    return;
                                  }
                                }
                                if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
                                const nextStep = 3;
                                setSignupStep(nextStep);
                                saveRegistrationDraft(nextStep, {
                                  role: selectedRole,
                                  fullName: fullName.trim(),
                                  gender,
                                  dob,
                                  addressLine,
                                  locality,
                                  stateName,
                                  district,
                                  pincode,
                                  legalState,
                                  clientTimestamp: Date.now(),
                                });
                              }}
                              className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md flex items-center justify-center gap-2 group cursor-pointer"
                            >
                              Continue to Address
                              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* STEP 3: ADDRESS INFORMATION */}
                      {signupStep === 3 && (
                        <div className="space-y-4 pt-1">
                          <div className="space-y-0.5">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <MapPinLucide className="w-4 h-4 text-blue-400" />
                              Step 3: Address Information
                            </h4>
                            <p className="text-xs text-muted-foreground">Structured address details for platform registration.</p>
                          </div>

                          {/* Address Hierarchy Grouping */}
                          <div className="space-y-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-400/90 flex items-center gap-1.5">
                              <span>Primary Address</span>
                            </div>

                            <PremiumInput
                              label="Street / House / Building Address"
                              required
                              icon={MapPinLucide}
                              value={addressLine}
                              onChange={(e) => setAddressLine(e.target.value)}
                              placeholder="House / Street / Building"
                            />

                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-400/90 pt-1 flex items-center gap-1.5">
                              <span>Location Details</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <PremiumInput
                                label="Locality / Area"
                                icon={MapPinned}
                                value={locality}
                                onChange={(e) => setLocality(e.target.value)}
                                placeholder="e.g. Connaught Place"
                              />

                              <PremiumInput
                                label="District / City"
                                required
                                icon={Building2}
                                value={district}
                                onChange={(e) => setDistrict(e.target.value)}
                                placeholder="e.g. New Delhi"
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <PremiumSelect
                                label="State"
                                icon={MapIcon}
                                value={stateName}
                                onChange={(e) => setStateName(e.target.value)}
                                options={availableStates.map((st) => ({ value: st, label: st }))}
                              />

                              <PremiumInput
                                label="PIN Code (6 digits)"
                                required
                                icon={Hash}
                                maxLength={6}
                                value={pincode}
                                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                                placeholder="Enter 6-digit PIN"
                              />
                            </div>
                          </div>

                          {/* Baseline Action Row */}
                          <div className="flex items-center justify-between gap-3 pt-2">
                            <button
                              type="button"
                              onClick={() => setSignupStep(2)}
                              className="px-4 py-2 bg-background hover:bg-card border border-border rounded-xl text-xs font-semibold text-foreground dark:hover:text-white transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" /> Back
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!addressLine.trim() || !district.trim() || !pincode.trim()) {
                                  toast.error("Please fill in address line, district, and PIN code.");
                                  return;
                                }
                                if (pincode.trim().length !== 6) {
                                  toast.error("PIN code must be exactly 6 digits.");
                                  return;
                                }
                                if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
                                const nextStep = 4;
                                setSignupStep(nextStep);
                                saveRegistrationDraft(nextStep, {
                                  role: selectedRole,
                                  fullName: fullName.trim(),
                                  gender,
                                  dob,
                                  addressLine,
                                  locality,
                                  stateName,
                                  district,
                                  pincode,
                                  legalState,
                                  clientTimestamp: Date.now(),
                                });
                              }}
                              className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl transition-all shadow-md flex items-center gap-2 group cursor-pointer"
                            >
                              Continue to Review
                              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* STEP 4: LEGAL AGREEMENTS & SUBMIT APPLICATION */}
                      {signupStep === 4 && (
                        <form onSubmit={handleFinalCreateAccount} className="space-y-4 pt-1">
                          <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <FileText size={16} className="text-blue-400" />
                                Step 4: Legal Agreements
                              </h4>
                              <p className="text-xs text-muted-foreground">Review required policies to submit registration application.</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSignupStep(3)}
                              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" /> Back
                            </button>
                          </div>

                          {/* Mandatory Legal Review List (Checkboxes disabled until reviewed & accepted) */}
                          <div className="p-4 rounded-2xl bg-background/60 border border-border space-y-3">
                            
                            {/* Terms & Conditions Row */}
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-background/80 border border-border/80">
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  disabled={!legalState.terms.accepted}
                                  checked={legalState.terms.accepted}
                                  onChange={(e) =>
                                    setLegalState((prev) => ({
                                      ...prev,
                                      terms: { ...prev.terms, accepted: e.target.checked },
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-border bg-card text-blue-600 focus:ring-primary disabled:opacity-40"
                                />
                                <span className="text-xs text-foreground">
                                  Terms & Conditions <span className="text-red-400">*</span>
                                </span>
                              </div>
                              {!legalState.terms.accepted ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveLegalModal("terms")}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg transition-all cursor-pointer"
                                >
                                  Review & Accept
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Accepted
                                </span>
                              )}
                            </div>

                            {/* Privacy Policy Row */}
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-background/80 border border-border/80">
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  disabled={!legalState.privacy.accepted}
                                  checked={legalState.privacy.accepted}
                                  onChange={(e) =>
                                    setLegalState((prev) => ({
                                      ...prev,
                                      privacy: { ...prev.privacy, accepted: e.target.checked },
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-border bg-card text-blue-600 focus:ring-primary disabled:opacity-40"
                                />
                                <span className="text-xs text-foreground">
                                  Privacy Policy <span className="text-red-400">*</span>
                                </span>
                              </div>
                              {!legalState.privacy.accepted ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveLegalModal("privacy")}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg transition-all cursor-pointer"
                                >
                                  Review & Accept
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Accepted
                                </span>
                              )}
                            </div>

                            {/* Refund Policy Row */}
                            <div className="flex items-center justify-between p-2.5 rounded-xl bg-background/80 border border-border/80">
                              <div className="flex items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  disabled={!legalState.refund.accepted}
                                  checked={legalState.refund.accepted}
                                  onChange={(e) =>
                                    setLegalState((prev) => ({
                                      ...prev,
                                      refund: { ...prev.refund, accepted: e.target.checked },
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-border bg-card text-blue-600 focus:ring-primary disabled:opacity-40"
                                />
                                <span className="text-xs text-foreground">
                                  Refund Policy <span className="text-red-400">*</span>
                                </span>
                              </div>
                              {!legalState.refund.accepted ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveLegalModal("refund")}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 rounded-lg transition-all cursor-pointer"
                                >
                                  Review & Accept
                                </button>
                              ) : (
                                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Accepted
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Submit Application Action Button */}
                          <div className="space-y-1.5">
                            <button
                              type="submit"
                              disabled={isLoading || isSubmittingRef.current || !legalState.terms.accepted || !legalState.privacy.accepted || !legalState.refund.accepted}
                              aria-busy={isLoading}
                              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl transition-all shadow-lg shadow-indigo-500/20 flex items-center justify-center gap-2 group cursor-pointer"
                            >
                              {isLoading ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                                  <span>{loadingText || "Submitting application..."}</span>
                                </>
                              ) : (
                                <>
                                  Submit Application
                                  <ShieldCheck className="w-4 h-4 group-hover:scale-110 transition-transform" />
                                </>
                              )}
                            </button>
                            <p className="text-[11px] text-muted-foreground text-center">
                              Your registration application will be submitted for administrator approval.
                            </p>
                          </div>
                        </form>
                      )}
                    </>
                  )}
                </motion.div>
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

          {/* Mobile/Tablet Sticky Bottom Mode Switcher Footer */}
          <div className="flex lg:hidden items-center justify-between text-xs text-muted-foreground p-4 border-t border-border/60 shrink-0 bg-background/95 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <span>{mode === "signin" ? "New to Prefix 4 Mock?" : "Already registered?"}</span>
            <button
              type="button"
              onClick={() => handleSwitchMode(mode === "signin" ? "signup" : "signin")}
              className="text-blue-400 font-semibold hover:underline cursor-pointer"
            >
              {mode === "signin" ? "Apply for Sign Up →" : "Sign In →"}
            </button>
          </div>
        </div>

        {/* OVERLAY LEGAL MODAL DIALOG (Enforces "I Understand & Accept" Click) */}
        {activeLegalModal !== "none" && (
          <div className="absolute inset-0 z-50 bg-background/90 backdrop-blur-md p-6 flex flex-col justify-between animate-in fade-in duration-200">
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" />
                {activeLegalModal === "terms" && "Terms & Conditions"}
                {activeLegalModal === "privacy" && "Privacy Policy"}
                {activeLegalModal === "refund" && "Refund Policy"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveLegalModal("none")}
                className="text-muted-foreground dark:hover:text-white p-1.5 rounded-lg bg-card border border-border cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="my-4 flex-1 overflow-y-auto text-xs text-foreground space-y-3 leading-relaxed pr-2 scrollbar-thin scrollbar-thumb-slate-700">
              {activeLegalModal === "terms" && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">1. Platform Services</p>
                  <p>Prefix 4 Mock provides academic mock examination tools, analytics, and content authoring features. By creating an account, you agree to abide by academic integrity policies.</p>
                  <p className="font-semibold text-slate-900 dark:text-white">2. Account Approval</p>
                  <p>New user registrations are provisioned in pending status and require administrator review before full dashboard features are activated.</p>
                </>
              )}
              {activeLegalModal === "privacy" && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">1. Data Privacy</p>
                  <p>We respect your privacy. Personal data including verified contacts, names, and address details are encrypted and strictly used for account verification and mock test personalization.</p>
                  <p className="font-semibold text-slate-900 dark:text-white">2. No Unsolicited Sharing</p>
                  <p>Prefix 4 Mock does not sell or rent user data to third parties.</p>
                </>
              )}
              {activeLegalModal === "refund" && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">1. Subscriptions & Packages</p>
                  <p>Mock test packages and expert authoring plans operate under clear entitlement rules. Refund requests for eligible subscriptions may be submitted within 7 days of purchase.</p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleAcceptLegalDocument(activeLegalModal)}
              className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold text-xs rounded-xl cursor-pointer transition-all shadow-md flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-white" />
              I Understand & Accept
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
