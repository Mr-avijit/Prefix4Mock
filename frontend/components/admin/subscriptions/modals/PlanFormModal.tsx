// frontend/components/admin/subscriptions/modals/PlanFormModal.tsx
"use client";

import React, { useState, useEffect } from "react";
import { CreditCard, X, RefreshCw, AlertTriangle, Shield, Check, Info } from "lucide-react";
import {
  SubscriptionPlan,
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  VisibilityType,
  PlanVisibility,
  PlanStatus,
  PlanLibraryAccess,
} from "@/types/admin-subscription";
import LibraryAccessConfigSection from "../shared/LibraryAccessConfigSection";

interface PlanFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: CreateSubscriptionPlanInput | UpdateSubscriptionPlanInput) => Promise<void>;
  isSaving: boolean;
  planToEdit: SubscriptionPlan | null;
}

const AVAILABLE_MOCK_TYPES = [
  { id: "sectional", label: "Sectional Mocks" },
  { id: "full_length", label: "Full-Length Mocks" },
  { id: "topic_wise", label: "Topic-Wise Mocks" },
  { id: "open_mock", label: "Open / Institutional Mocks" },
];

export default function PlanFormModal({
  isOpen,
  onClose,
  onSave,
  isSaving,
  planToEdit,
}: PlanFormModalProps) {
  // Form State
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [durationDays, setDurationDays] = useState("");
  const [visibilityType, setVisibilityType] = useState<VisibilityType>("student");
  const [visibility, setVisibility] = useState<PlanVisibility>("public");
  const [accentColor, setAccentColor] = useState("#8b5cf6");
  const [isPopular, setIsPopular] = useState(false);
  const [isRecommended, setIsRecommended] = useState(false);
  const [tierRank, setTierRank] = useState("0");
  const [status, setStatus] = useState<PlanStatus>("active");

  // Expert Permissions State
  const [maxMocksUnlimited, setMaxMocksUnlimited] = useState(false);
  const [maxMocksPerMonth, setMaxMocksPerMonth] = useState("");
  const [maxQuestionsPerMock, setMaxQuestionsPerMock] = useState("");
  const [canAuthorSolutions, setCanAuthorSolutions] = useState(false);
  const [canAccessControlRoom, setCanAccessControlRoom] = useState(false);
  const [canExportAnalytics, setCanExportAnalytics] = useState(false);
  const [allowedMockTypes, setAllowedMockTypes] = useState<string[]>([]);

  // Smart Library Access State
  const [libraryAccess, setLibraryAccess] = useState<PlanLibraryAccess>({
    access_type: "all_premium",
    exam_ids: [],
    exam_category_ids: [],
    subject_ids: [],
    topic_ids: [],
    resource_ids: [],
  });

  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (planToEdit) {
      setName(planToEdit.name);
      setCode(planToEdit.code);
      setDescription(planToEdit.description || "");
      setPrice(String(planToEdit.price));
      setCurrency(planToEdit.currency || "INR");
      setDurationDays(String(planToEdit.durationDays));
      setVisibilityType(planToEdit.visibilityType);
      setVisibility(planToEdit.visibility);
      setAccentColor(planToEdit.accentColor || "#8b5cf6");
      setIsPopular(planToEdit.isPopular);
      setIsRecommended(planToEdit.isRecommended);
      setTierRank(String(planToEdit.tierRank || 0));
      setStatus(planToEdit.status);

      // Load library access if present
      const rawLib = (planToEdit.permissions as any)?.library_access || planToEdit.libraryAccess;
      if (rawLib) {
        setLibraryAccess({
          access_type: rawLib.access_type || "all_premium",
          exam_ids: Array.isArray(rawLib.exam_ids) ? rawLib.exam_ids : [],
          exam_category_ids: Array.isArray(rawLib.exam_category_ids) ? rawLib.exam_category_ids : [],
          subject_ids: Array.isArray(rawLib.subject_ids) ? rawLib.subject_ids : [],
          topic_ids: Array.isArray(rawLib.topic_ids) ? rawLib.topic_ids : [],
          resource_ids: Array.isArray(rawLib.resource_ids) ? rawLib.resource_ids : [],
        });
      } else {
        setLibraryAccess({
          access_type: "all_premium",
          exam_ids: [],
          exam_category_ids: [],
          subject_ids: [],
          topic_ids: [],
          resource_ids: [],
        });
      }

      // Load expert permissions if present
      if (planToEdit.visibilityType === "expert" && planToEdit.permissions) {
        const perms = planToEdit.permissions;
        if (perms.max_mocks_per_month === -1) {
          setMaxMocksUnlimited(true);
          setMaxMocksPerMonth("30");
        } else {
          setMaxMocksUnlimited(false);
          setMaxMocksPerMonth(String(perms.max_mocks_per_month || 30));
        }
        setMaxQuestionsPerMock(String(perms.max_questions_per_mock || 100));
        setCanAuthorSolutions(!!perms.can_author_solutions);
        setCanAccessControlRoom(!!perms.can_access_control_room);
        setCanExportAnalytics(!!perms.can_export_analytics);
        setAllowedMockTypes(Array.isArray(perms.allowed_mock_types) ? perms.allowed_mock_types : ["sectional"]);
      }
    } else {
      setName("");
      setCode("");
      setDescription("");
      setPrice("");
      setCurrency("INR");
      setDurationDays("");
      setVisibilityType("student");
      setVisibility("public");
      setAccentColor("#8b5cf6");
      setIsPopular(false);
      setIsRecommended(false);
      setTierRank("0");
      setStatus("active");
      setMaxMocksUnlimited(false);
      setMaxMocksPerMonth("");
      setMaxQuestionsPerMock("");
      setCanAuthorSolutions(false);
      setCanAccessControlRoom(false);
      setCanExportAnalytics(false);
      setAllowedMockTypes([]);
      setLibraryAccess({
        access_type: "all_premium",
        exam_ids: [],
        exam_category_ids: [],
        subject_ids: [],
        topic_ids: [],
        resource_ids: [],
      });
    }
    setFormError(null);
  }, [planToEdit, isOpen]);

  if (!isOpen) return null;

  const toggleMockType = (typeId: string) => {
    setAllowedMockTypes((prev) =>
      prev.includes(typeId) ? prev.filter((t) => t !== typeId) : [...prev, typeId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedPrice = parseFloat(price);
    const parsedDuration = parseInt(durationDays, 10);
    const parsedTier = parseInt(tierRank, 10) || 0;

    if (isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError("Price must be a valid non-negative number.");
      return;
    }

    if (isNaN(parsedDuration) || parsedDuration < 1) {
      setFormError("Duration must be an integer of at least 1 day.");
      return;
    }

    let permissionsPayload: any = {};

    if (visibilityType === "expert") {
      const parsedMaxMocks = maxMocksUnlimited ? -1 : parseInt(maxMocksPerMonth, 10);
      const parsedMaxQuestions = parseInt(maxQuestionsPerMock, 10);

      if (isNaN(parsedMaxQuestions) || parsedMaxQuestions < 1) {
        setFormError("Max Questions per Mock must be at least 1.");
        return;
      }

      if (!maxMocksUnlimited && (isNaN(parsedMaxMocks) || parsedMaxMocks < 0)) {
        setFormError("Max Mocks per Month must be non-negative or marked unlimited.");
        return;
      }

      if (allowedMockTypes.length === 0) {
        setFormError("Expert plans must select at least one allowed mock type.");
        return;
      }

      permissionsPayload = {
        max_mocks_per_month: parsedMaxMocks,
        max_questions_per_mock: parsedMaxQuestions,
        can_author_solutions: canAuthorSolutions,
        can_access_control_room: canAccessControlRoom,
        can_export_analytics: canExportAnalytics,
        allowed_mock_types: allowedMockTypes,
      };
    }

    permissionsPayload.library_access = libraryAccess;

    const payload: any = {
      name,
      description: description.trim() || null,
      price: parsedPrice,
      currency,
      duration_days: parsedDuration,
      visibility_type: visibilityType,
      visibility,
      accent_color: accentColor,
      is_popular: isPopular,
      is_recommended: isRecommended,
      tier_rank: parsedTier,
      status,
      permissions: permissionsPayload,
      library_access: libraryAccess,
    };

    if (!planToEdit) {
      if (!code.trim()) {
        setFormError("Plan Code is required.");
        return;
      }
      payload.code = code.trim().toUpperCase();
    }

    onSave(payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-card border border-border rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10 text-primary">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground">
                {planToEdit ? `Edit Plan: ${planToEdit.name}` : "Create New Subscription Plan"}
              </h3>
              <p className="text-xs text-muted-foreground">
                {planToEdit
                  ? `Immutable plan code: ${planToEdit.code}`
                  : "Configure pricing, audience, duration, and feature bounds"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isSaving}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {formError && (
            <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Basic Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Plan Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Student Pro Yearly"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Plan Code * {planToEdit && "(Immutable)"}
              </label>
              <input
                type="text"
                required
                disabled={!!planToEdit}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. STD_PRO_YEARLY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary of plan benefits and target audience..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>

          {/* Pricing & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Price *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Currency
              </label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Duration (Days) *
              </label>
              <input
                type="number"
                min="1"
                required
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          {/* Audience, Visibility & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Target Role *
              </label>
              <select
                value={visibilityType}
                onChange={(e) => setVisibilityType(e.target.value as VisibilityType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              >
                <option value="student">Student</option>
                <option value="aspirant">Aspirant</option>
                <option value="both">Both (Student & Aspirant)</option>
                <option value="expert">Expert Faculty</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Visibility
              </label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as PlanVisibility)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              >
                <option value="public">Public</option>
                <option value="private">Private (Invite/Admin Only)</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Plan Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PlanStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-hidden focus:ring-2 focus:ring-primary/40"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {/* Visual Attributes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-2 border-t border-border/60">
            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Accent Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-24 px-2 py-1.5 rounded-lg border border-border bg-background text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Tier Rank
              </label>
              <input
                type="number"
                min="0"
                value={tierRank}
                onChange={(e) => setTierRank(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-border bg-background text-sm"
              />
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary w-4 h-4"
                />
                Mark as "Popular"
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={isRecommended}
                  onChange={(e) => setIsRecommended(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary w-4 h-4"
                />
                Mark as "Recommended"
              </label>
            </div>
          </div>

          {/* SMART LIBRARY ACCESS ENTITLEMENT */}
          <LibraryAccessConfigSection
            value={libraryAccess}
            onChange={setLibraryAccess}
            targetRole={visibilityType}
            disabled={isSaving}
          />

          {/* EXPERT PERMISSIONS SECTION (If target role is Expert) */}
          {visibilityType === "expert" && (
            <div className="p-4 rounded-xl bg-purple-500/5 border border-purple-500/20 space-y-4">
              <div className="flex items-center gap-2 text-purple-700 dark:text-purple-300 font-bold text-sm">
                <Shield className="w-4 h-4" />
                Expert Faculty Permissions & Quota Limits
              </div>

              {/* Usage Bounds */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-muted-foreground">Mocks per Month</label>
                    <label className="flex items-center gap-1.5 text-xs text-purple-600 dark:text-purple-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={maxMocksUnlimited}
                        onChange={(e) => setMaxMocksUnlimited(e.target.checked)}
                        className="rounded border-border w-3.5 h-3.5"
                      />
                      Unlimited (-1)
                    </label>
                  </div>
                  <input
                    type="number"
                    disabled={maxMocksUnlimited}
                    min="1"
                    value={maxMocksUnlimited ? "Unlimited" : maxMocksPerMonth}
                    onChange={(e) => setMaxMocksPerMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs text-muted-foreground mb-1">
                    Max Questions per Mock *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={maxQuestionsPerMock}
                    onChange={(e) => setMaxQuestionsPerMock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm"
                  />
                </div>
              </div>

              {/* Feature Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer p-2.5 rounded-lg border border-border bg-background/50">
                  <input
                    type="checkbox"
                    checked={canAuthorSolutions}
                    onChange={(e) => setCanAuthorSolutions(e.target.checked)}
                    className="rounded border-border w-4 h-4 text-purple-600"
                  />
                  <span>Author Solutions</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer p-2.5 rounded-lg border border-border bg-background/50">
                  <input
                    type="checkbox"
                    checked={canAccessControlRoom}
                    onChange={(e) => setCanAccessControlRoom(e.target.checked)}
                    className="rounded border-border w-4 h-4 text-purple-600"
                  />
                  <span>Control Room Access</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer p-2.5 rounded-lg border border-border bg-background/50">
                  <input
                    type="checkbox"
                    checked={canExportAnalytics}
                    onChange={(e) => setCanExportAnalytics(e.target.checked)}
                    className="rounded border-border w-4 h-4 text-purple-600"
                  />
                  <span>Export Analytics</span>
                </label>
              </div>

              {/* Allowed Mock Types */}
              <div>
                <label className="block text-xs text-muted-foreground mb-1.5">
                  Allowed Mock Assessment Types *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {AVAILABLE_MOCK_TYPES.map((type) => {
                    const isSelected = allowedMockTypes.includes(type.id);
                    return (
                      <button
                        type="button"
                        key={type.id}
                        onClick={() => toggleMockType(type.id)}
                        className={`p-2 text-xs rounded-lg border text-left transition-all flex items-center justify-between ${
                          isSelected
                            ? "bg-purple-600/10 border-purple-500 text-purple-700 dark:text-purple-300 font-medium"
                            : "border-border text-muted-foreground hover:bg-muted/50"
                        }`}
                      >
                        <span>{type.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-purple-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 text-sm font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : planToEdit ? (
                "Update Plan"
              ) : (
                "Create Plan"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

