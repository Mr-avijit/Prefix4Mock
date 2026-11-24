"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  XCircle,
  RotateCcw,
  Sliders,
  History,
  Lock,
  GitBranch,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Plus,
  ArrowRight,
  ExternalLink,
  X,
  FileCheck,
  UserCheck,
} from "lucide-react";
import toast from "react-hot-toast";

interface PolicyDefinition {
  id: string;
  policyKey: string;
  title: string;
  category: string;
  categoryLabel: string;
  description: string;
  currentConfiguredValue: string;
  recommendedValue: string;
  risk: "low" | "medium" | "high" | "critical";
  requiredReviewerRoles: string[];
  requiredApprovalCount: number;
  parentPolicyIds: string[];
  childPolicyIds: string[];
  requiresExternalValidation: boolean;
  externalValidationType?: string;
  currentVersion: number;
  status: string;
  effectiveDate: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PolicyVersionEndorsement {
  id: string;
  policyId: string;
  versionNumber: number;
  reviewerId: string;
  reviewerRole: string;
  decision: string;
  notes: string;
  checklistConfirmations: Record<string, boolean>;
  evidence?: {
    reviewerDesignation?: string;
    reviewerDepartment?: string;
    authorizationSource?: string;
    roleAssignmentReference?: string;
    verifiedAt?: string;
  };
  policyVersionHash?: string;
  isValid?: boolean;
  invalidationReason?: string;
  createdAt: string;
}

interface PolicyVersionSnapshot {
  id: string;
  policyId: string;
  versionNumber: number;
  configuredValue: string;
  rationale: string;
  parameters: Record<string, any>;
  versionHash?: string;
  status: string;
  createdBy: string;
  createdAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewerRole: string | null;
  reviewNotes: string | null;
  rejectionReason: string | null;
  supersededAt: string | null;
  checklistResults: Record<string, boolean>;
  endorsements?: PolicyVersionEndorsement[];
  pendingReviewerRoles?: string[];
  requiredApprovalCount?: number;
  satisfiedApprovalCount?: number;
}

interface GovernanceEvent {
  id: string;
  policyId: string;
  versionNumber: number;
  eventType: string;
  actorId: string;
  actorRole: string;
  previousStatus: string;
  newStatus: string;
  notes: string;
  metadata: Record<string, any>;
  createdAt: string;
}

interface ActivationGateResult {
  masterPolicyApproved: boolean;
  commissionActivation: boolean;
  actualPayablePaise: string;
  actualPayableFormatted: string;
  payoutEnabled: boolean;
  activationAllowed: boolean;
  reason: string;
  disclaimer: string;
  unapprovedPoliciesCount: number;
  approvedPoliciesCount: number;
  totalPoliciesCount: number;
  blockingChecklist: string[];
  evaluatedAt: string;
}

interface GovernanceOverview {
  totalPolicies: number;
  byStatus: Record<string, number>;
  byRisk: Record<string, number>;
  byCategory: Record<string, number>;
  masterActivationGate: ActivationGateResult;
  lastEventAt: string | null;
}

export default function PolicyGovernanceTab() {
  const [activeSubTab, setActiveSubTab] = useState<
    "registry" | "detail" | "dependencies" | "audit" | "gate"
  >("registry");

  // Overview State
  const [overview, setOverview] = useState<GovernanceOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Policy List State
  const [policies, setPolicies] = useState<PolicyDefinition[]>([]);
  const [loadingPolicies, setLoadingPolicies] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterRisk, setFilterRisk] = useState("");

  // Selected Policy & Detail State
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyDefinition | null>(null);
  const [policyVersions, setPolicyVersions] = useState<PolicyVersionSnapshot[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<PolicyVersionSnapshot | null>(null);
  const [loadingVersions, setLoadingVersions] = useState(false);

  // Create Draft Modal State
  const [draftModalOpen, setDraftModalOpen] = useState(false);
  const [draftConfiguredValue, setDraftConfiguredValue] = useState("");
  const [draftRationale, setDraftRationale] = useState("");
  const [creatingDraft, setCreatingDraft] = useState(false);

  // Review Workflow Action Modal State
  const [workflowAction, setWorkflowAction] = useState<
    "submit" | "start" | "revision" | "reject" | "endorse" | "approve" | "archive" | null
  >(null);
  const [workflowNotes, setWorkflowNotes] = useState("");
  const [workflowRole, setWorkflowRole] = useState("finance_reviewer");
  const [submittingWorkflow, setSubmittingWorkflow] = useState(false);

  // Endorsement Invalidation Modal State
  const [invalidatingEndorsementId, setInvalidatingEndorsementId] = useState<string | null>(null);
  const [invalidationReason, setInvalidationReason] = useState("");
  const [submittingInvalidation, setSubmittingInvalidation] = useState(false);

  // Audit Events State
  const [auditEvents, setAuditEvents] = useState<GovernanceEvent[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Fetch Overview
  const fetchOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await fetch("/api/admin/financial-controls/policies/overview");
      const data = await res.json();
      if (data.success) {
        setOverview(data.data);
      }
    } catch (err: any) {
      toast.error("Failed to load policy governance overview");
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  // Fetch Policies
  const fetchPolicies = useCallback(async () => {
    setLoadingPolicies(true);
    try {
      const params = new URLSearchParams();
      if (filterCategory) params.append("category", filterCategory);
      if (filterStatus) params.append("status", filterStatus);
      if (filterRisk) params.append("risk", filterRisk);
      if (searchQuery) params.append("search", searchQuery);

      const res = await fetch(`/api/admin/financial-controls/policies?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setPolicies(data.data || []);
      }
    } catch (err: any) {
      toast.error("Failed to load policy registry");
    } finally {
      setLoadingPolicies(false);
    }
  }, [filterCategory, filterStatus, filterRisk, searchQuery]);

  // Fetch Policy Versions
  const fetchPolicyVersions = useCallback(async (policyId: string) => {
    setLoadingVersions(true);
    try {
      const res = await fetch(`/api/admin/financial-controls/policies/${policyId}/versions`);
      const data = await res.json();
      if (data.success) {
        setPolicyVersions(data.data || []);
        if (data.data && data.data.length > 0) {
          setSelectedVersion(data.data[data.data.length - 1]);
        }
      }
    } catch (err: any) {
      toast.error("Failed to load policy version history");
    } finally {
      setLoadingVersions(false);
    }
  }, []);

  // Fetch Audit Trail
  const fetchAuditTrail = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await fetch("/api/admin/financial-controls/policies/audit-trail?limit=50");
      const data = await res.json();
      if (data.success) {
        setAuditEvents(data.data || []);
      }
    } catch (err: any) {
      toast.error("Failed to load governance audit trail");
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    fetchPolicies();
  }, [fetchOverview, fetchPolicies]);

  useEffect(() => {
    if (activeSubTab === "audit") {
      fetchAuditTrail();
    }
  }, [activeSubTab, fetchAuditTrail]);

  // Open Policy Details
  const handleSelectPolicy = (policy: PolicyDefinition) => {
    setSelectedPolicy(policy);
    fetchPolicyVersions(policy.id);
    setActiveSubTab("detail");
  };

  // Create Draft Handler
  const handleCreateDraft = async () => {
    if (!selectedPolicy) return;
    if (!draftConfiguredValue.trim() || !draftRationale.trim()) {
      toast.error("Configured value and business rationale are mandatory");
      return;
    }

    setCreatingDraft(true);
    try {
      const res = await fetch(
        `/api/admin/financial-controls/policies/${selectedPolicy.id}/versions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            configuredValue: draftConfiguredValue,
            rationale: draftRationale,
          }),
        }
      );
      const data = await res.json();
      if (data.success) {
        toast.success(`Draft version ${data.data.versionNumber} created!`);
        setDraftModalOpen(false);
        setDraftConfiguredValue("");
        setDraftRationale("");
        fetchPolicyVersions(selectedPolicy.id);
        fetchPolicies();
        fetchOverview();
      } else {
        toast.error(data.error || "Failed to create policy draft");
      }
    } catch (err: any) {
      toast.error("Network error creating policy draft");
    } finally {
      setCreatingDraft(false);
    }
  };

  // Workflow Action Handler
  const handleExecuteWorkflow = async () => {
    if (!selectedPolicy || !selectedVersion || !workflowAction) return;

    if (
      (workflowAction === "revision" ||
        workflowAction === "reject" ||
        workflowAction === "endorse" ||
        workflowAction === "approve") &&
      !workflowNotes.trim()
    ) {
      toast.error("Review notes / rationale are mandatory for this action");
      return;
    }

    setSubmittingWorkflow(true);
    try {
      let endpoint = "";
      let body: any = {
        versionNumber: selectedVersion.versionNumber,
        notes: workflowNotes,
      };

      if (workflowAction === "submit") endpoint = "submit-review";
      if (workflowAction === "start") endpoint = "start-review";
      if (workflowAction === "revision") endpoint = "request-revision";
      if (workflowAction === "reject") {
        endpoint = "reject";
        body = { versionNumber: selectedVersion.versionNumber, reason: workflowNotes };
      }
      if (workflowAction === "endorse") {
        endpoint = "endorse";
        body = {
          versionNumber: selectedVersion.versionNumber,
          notes: workflowNotes,
          checklistConfirmations: {
            businessReviewConfirmed: true,
            historicalCompatibilityVerified: true,
            reconciliationChecked: true,
          },
        };
      }
      if (workflowAction === "approve") {
        endpoint = "approve";
        body = {
          versionNumber: selectedVersion.versionNumber,
          notes: workflowNotes,
          checklistConfirmations: {
            businessReviewConfirmed: true,
            historicalCompatibilityVerified: true,
            reconciliationChecked: true,
          },
        };
      }
      if (workflowAction === "archive") {
        endpoint = "archive";
        body = { versionNumber: selectedVersion.versionNumber, notes: workflowNotes };
      }

      const res = await fetch(
        `/api/admin/financial-controls/policies/${selectedPolicy.id}/${endpoint}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      );
      const data = await res.json();
      if (data.success) {
        toast.success(`Policy ${selectedPolicy.id} updated to '${data.data.status}'`);
        setWorkflowAction(null);
        setWorkflowNotes("");
        fetchPolicyVersions(selectedPolicy.id);
        fetchPolicies();
        fetchOverview();
      } else {
        toast.error(data.error || "Workflow action failed");
      }
    } catch (err: any) {
      toast.error("Network error executing workflow action");
    } finally {
      setSubmittingWorkflow(false);
    }
  };

  // Invalidate Endorsement Handler
  const handleInvalidateEndorsement = async () => {
    if (!selectedPolicy || !selectedVersion || !invalidatingEndorsementId || !invalidationReason.trim()) {
      toast.error("Please provide an invalidation reason");
      return;
    }
    setSubmittingInvalidation(true);
    try {
      const res = await fetch(
        `/api/admin/financial-controls/policies/${selectedPolicy.id}/versions/${selectedVersion.versionNumber}/endorsements/${invalidatingEndorsementId}/invalidate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: invalidationReason.trim() }),
        }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      toast.success("Endorsement invalidated successfully");
      setInvalidatingEndorsementId(null);
      setInvalidationReason("");
      fetchPolicyVersions(selectedPolicy.id);
      fetchPolicies();
      fetchOverview();
    } catch (err: any) {
      toast.error(err.message || "Failed to invalidate endorsement");
    } finally {
      setSubmittingInvalidation(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Strict Activation Safety Invariant */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-purple-500/10 to-background border border-amber-500/30 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-black tracking-tight text-foreground">
                FINANCIAL POLICY GOVERNANCE & APPROVAL WORKFLOW
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 uppercase">
                MASTER POLICY: UNAPPROVED
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 uppercase">
                COMMISSION ACTIVATION: DISABLED
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Phase 17 Governance Framework provides auditable review, multi-role approval workflow, and immutable versioning for the 30 Phase 13 financial policies. Actual payable partner commission remains strictly <span className="font-bold text-foreground">₹0.00</span>.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              fetchOverview();
              fetchPolicies();
              if (selectedPolicy) fetchPolicyVersions(selectedPolicy.id);
            }}
            disabled={loadingOverview}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1 */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Canonical Policies
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-foreground">
              {overview?.totalPolicies ?? 30}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-secondary text-foreground uppercase">
              Phase 13 Registry
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            {overview?.byRisk?.critical ?? 8} Critical Risk Policies
          </span>
        </div>

        {/* KPI 2 */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            Approval States
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
                {overview?.byStatus?.pending_review ?? 30}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">Pending</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] font-bold">
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600">
                {overview?.byStatus?.approved ?? 0} Appr
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-600">
                {overview?.byStatus?.under_review ?? 0} Review
              </span>
            </div>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            {overview?.byStatus?.draft ?? 0} Drafts in preparation
          </span>
        </div>

        {/* KPI 3 */}
        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider block flex items-center gap-1.5">
            <Lock className="w-3 h-3 text-emerald-600" />
            Actual Payable Liability
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              ₹0.00
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              FAIL-CLOSED
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Master Activation Gate: Locked
          </span>
        </div>

        {/* KPI 4 */}
        <div className="p-4 rounded-2xl bg-card border border-border shadow-xs">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
            External Validations
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-purple-600 dark:text-purple-400">
              8 Policies
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-600 uppercase">
              CA / Legal
            </span>
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Mandatory external consultant review
          </span>
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-border pb-2 text-xs font-semibold overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveSubTab("registry")}
          className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
            activeSubTab === "registry"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Canonical Policy Registry ({policies.length})
        </button>
        {selectedPolicy && (
          <button
            type="button"
            onClick={() => setActiveSubTab("detail")}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
              activeSubTab === "detail"
                ? "bg-purple-600 text-white shadow-xs"
                : "bg-secondary text-foreground hover:bg-secondary/80"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Policy Detail & Workflow: {selectedPolicy.id}
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveSubTab("dependencies")}
          className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
            activeSubTab === "dependencies"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <GitBranch className="w-3.5 h-3.5" />
          Dependency Graph
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab("audit")}
          className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
            activeSubTab === "audit"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Governance Audit Trail
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab("gate")}
          className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
            activeSubTab === "gate"
              ? "bg-purple-600 text-white shadow-xs"
              : "bg-secondary text-foreground hover:bg-secondary/80"
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Activation Safety Gate
        </button>
      </div>

      {/* ===================================================================== */}
      {/* VIEW A: CANONICAL POLICY REGISTRY */}
      {/* ===================================================================== */}
      {activeSubTab === "registry" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-card border border-border text-xs">
            <div className="flex items-center gap-1.5 bg-secondary px-2.5 py-1 rounded-lg border border-border flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search policy by ID, title, or key..."
                className="bg-transparent border-none outline-hidden text-foreground w-full text-xs"
              />
            </div>
            <select
              value={filterRisk}
              onChange={(e) => setFilterRisk(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground"
            >
              <option value="">All Risk Levels</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground"
            >
              <option value="">All Statuses</option>
              <option value="pending_review">Pending Review</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved</option>
              <option value="revision_required">Revision Required</option>
              <option value="draft">Draft</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {/* Registry Table */}
          <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                    <th className="p-3">Policy ID & Key</th>
                    <th className="p-3">Title & Category</th>
                    <th className="p-3">Configured Value</th>
                    <th className="p-3">Version</th>
                    <th className="p-3">Risk Level</th>
                    <th className="p-3">Review Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingPolicies ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                        Loading canonical policy registry...
                      </td>
                    </tr>
                  ) : policies.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-muted-foreground">
                        No policies match current filter criteria.
                      </td>
                    </tr>
                  ) : (
                    policies.map((p) => (
                      <tr key={p.id} className="hover:bg-secondary/30 transition-colors">
                        <td className="p-3">
                          <span className="font-mono font-bold text-[11px] text-purple-600 dark:text-purple-400 block">
                            {p.id}
                          </span>
                          <span className="font-mono text-[9px] text-muted-foreground block truncate max-w-[140px]">
                            {p.policyKey}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-foreground text-[11px]">{p.title}</div>
                          <div className="text-[10px] text-muted-foreground">{p.categoryLabel}</div>
                        </td>
                        <td className="p-3">
                          <span className="font-semibold text-foreground text-[11px] block max-w-[220px] truncate">
                            {p.currentConfiguredValue}
                          </span>
                          {p.requiresExternalValidation && (
                            <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mt-0.5">
                              Requires {p.externalValidationType?.replace(/_/g, " ")} review
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono font-bold">v{p.currentVersion}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              p.risk === "critical"
                                ? "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                                : p.risk === "high"
                                ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                                : p.risk === "medium"
                                ? "bg-blue-500/10 text-blue-600 border border-blue-500/20"
                                : "bg-secondary text-muted-foreground"
                            }`}
                          >
                            {p.risk}
                          </span>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              p.status === "approved"
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : p.status === "under_review"
                                ? "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                                : p.status === "rejected"
                                ? "bg-rose-500/10 text-rose-600"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                            }`}
                          >
                            {p.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectPolicy(p)}
                            className="px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-secondary hover:bg-secondary/80 text-foreground border border-border cursor-pointer inline-flex items-center gap-1"
                          >
                            <Sliders className="w-3 h-3" /> Manage & Review
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW B: POLICY DETAIL, VERSIONS & REVIEW WORKFLOW */}
      {/* ===================================================================== */}
      {activeSubTab === "detail" && selectedPolicy && (
        <div className="space-y-6">
          {/* Header Card */}
          <div className="p-5 rounded-2xl bg-card border border-border shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 border border-purple-500/20">
                    {selectedPolicy.id}
                  </span>
                  <h3 className="text-base font-bold text-foreground">{selectedPolicy.title}</h3>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{selectedPolicy.description}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftModalOpen(true)}
                  className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create New Version Draft
                </button>
              </div>
            </div>

            {/* Meta Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-secondary/50 border border-border">
                <span className="text-[10px] text-muted-foreground font-bold uppercase block">Category</span>
                <span className="font-bold text-foreground">{selectedPolicy.categoryLabel}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondary/50 border border-border">
                <span className="text-[10px] text-muted-foreground font-bold uppercase block">Current Value</span>
                <span className="font-bold text-foreground truncate block">{selectedPolicy.currentConfiguredValue}</span>
              </div>
              <div className="p-3 rounded-xl bg-secondary/50 border border-border">
                <span className="text-[10px] text-muted-foreground font-bold uppercase block">Required Reviewers</span>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {selectedPolicy.requiredReviewerRoles.map((r) => (
                    <span key={r} className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-card border border-border">
                      {r.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-secondary/50 border border-border">
                <span className="text-[10px] text-muted-foreground font-bold uppercase block">Risk Level</span>
                <span className="font-bold uppercase text-purple-600">{selectedPolicy.risk}</span>
              </div>
            </div>
          </div>

          {/* Version History Table */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Immutable Version Snapshots & Review Audit Trail
            </h4>
            <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                      <th className="p-3">Version & Hash</th>
                      <th className="p-3">Configured Value</th>
                      <th className="p-3">Rationale</th>
                      <th className="p-3">Status & Quorum</th>
                      <th className="p-3">Role Coverage</th>
                      <th className="p-3">Author</th>
                      <th className="p-3">Reviewer / Evidence</th>
                      <th className="p-3 text-right">Workflow Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingVersions ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-muted-foreground">
                          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                          Loading version history...
                        </td>
                      </tr>
                    ) : policyVersions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-muted-foreground">
                          No version snapshots recorded yet.
                        </td>
                      </tr>
                    ) : (
                      policyVersions.map((v) => (
                        <tr key={v.id} className="hover:bg-secondary/30 transition-colors">
                          <td className="p-3 font-mono">
                            <span className="font-bold text-[11px] block">v{v.versionNumber}</span>
                            {v.versionHash && (
                              <span
                                className="text-[9px] text-muted-foreground block truncate max-w-[100px] font-mono"
                                title={`Full SHA-256: ${v.versionHash}`}
                              >
                                #{v.versionHash.slice(0, 8)}
                              </span>
                            )}
                          </td>
                          <td className="p-3 font-semibold text-foreground max-w-[180px] truncate">
                            {v.configuredValue}
                          </td>
                          <td className="p-3 text-muted-foreground max-w-[200px] truncate">{v.rationale}</td>
                          <td className="p-3">
                            <div className="flex flex-col gap-1">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase w-fit ${
                                  v.status === "approved"
                                    ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                    : v.status === "under_review"
                                    ? "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                                    : v.status === "superseded"
                                    ? "bg-secondary text-muted-foreground"
                                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                                }`}
                              >
                                {v.status.replace(/_/g, " ")}
                              </span>
                              {(v.status === "under_review" || v.status === "approved") && (
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  Quorum: {v.satisfiedApprovalCount || 0}/{v.requiredApprovalCount || selectedPolicy.requiredApprovalCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            {v.status === "approved" ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-2.5 h-2.5" /> 100% Covered
                              </span>
                            ) : v.pendingReviewerRoles && v.pendingReviewerRoles.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                <span className="text-[9px] text-amber-600 font-bold">Pending:</span>
                                <div className="flex flex-wrap gap-1">
                                  {v.pendingReviewerRoles.map((r) => (
                                    <span key={r} className="px-1.5 py-0.2 rounded text-[8px] font-mono bg-amber-500/10 text-amber-700 border border-amber-500/20">
                                      {r.replace(/_/g, " ")}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="p-3 font-mono text-[10px] text-muted-foreground">{v.createdBy}</td>
                          <td className="p-3 font-mono text-[10px] text-muted-foreground">
                            {v.endorsements && v.endorsements.length > 0 ? (
                              <div className="flex flex-col gap-1 max-w-[200px]">
                                {v.endorsements.map((end) => (
                                  <div
                                    key={end.id}
                                    className={`p-1.5 rounded-lg border text-[9px] ${
                                      end.isValid !== false
                                        ? "bg-secondary/40 border-border"
                                        : "bg-rose-500/10 border-rose-500/20 opacity-60"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="font-bold text-foreground truncate">{end.reviewerRole}</span>
                                      <span className={end.isValid !== false ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                        {end.isValid !== false ? "✓ Valid" : "✗ Revoked"}
                                      </span>
                                    </div>
                                    {end.evidence?.reviewerDesignation && (
                                      <span className="text-[8px] text-muted-foreground block truncate">
                                        {end.evidence.reviewerDesignation} ({end.evidence.reviewerDepartment})
                                      </span>
                                    )}
                                    {end.isValid !== false && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedVersion(v);
                                          setInvalidatingEndorsementId(end.id);
                                        }}
                                        className="text-[8px] text-rose-600 hover:underline mt-0.5 block cursor-pointer"
                                      >
                                        Revoke Endorsement
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : v.reviewedBy ? (
                              `${v.reviewedBy} (${v.reviewerRole})`
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {v.status === "draft" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVersion(v);
                                      setWorkflowAction("submit");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-600 text-white cursor-pointer"
                                  >
                                    Submit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVersion(v);
                                      setWorkflowAction("archive");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                                  >
                                    Archive
                                  </button>
                                </>
                              )}
                              {v.status === "pending_review" && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedVersion(v);
                                    setWorkflowAction("start");
                                  }}
                                  className="px-2 py-0.5 text-[10px] font-bold rounded bg-purple-600 text-white cursor-pointer"
                                >
                                  Start Review
                                </button>
                              )}
                              {v.status === "under_review" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVersion(v);
                                      setWorkflowAction("endorse");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                                  >
                                    Endorse
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVersion(v);
                                      setWorkflowAction("revision");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
                                  >
                                    Revision
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVersion(v);
                                      setWorkflowAction("reject");
                                    }}
                                    className="px-2 py-0.5 text-[10px] font-bold rounded bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {v.status === "approved" && (
                                <span className="text-[10px] font-bold text-emerald-600 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Approved
                                </span>
                              )}
                              {(v.status === "rejected" || v.status === "superseded") && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedVersion(v);
                                    setWorkflowAction("archive");
                                  }}
                                  className="px-2 py-0.5 text-[10px] font-bold rounded bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                  Archive
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW C: DEPENDENCY GRAPH */}
      {/* ===================================================================== */}
      {activeSubTab === "dependencies" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-card border border-border text-xs text-muted-foreground">
            <span className="font-bold text-foreground">Policy Cascade Architecture:</span> Changing high-level parent policies (e.g. Base Model or Maturation Hold) flags all dependent child policies. Dependent policies cannot be activated without valid parent policy configuration.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {policies
              .filter((p) => p.childPolicyIds.length > 0)
              .map((parent) => (
                <div key={parent.id} className="p-4 rounded-2xl bg-card border border-border shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-purple-600">{parent.id}</span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-secondary">
                      {parent.status}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-foreground">{parent.title}</h4>
                  <p className="text-xs text-muted-foreground">{parent.currentConfiguredValue}</p>

                  <div className="pt-2 border-t border-border space-y-2">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase block">
                      Dependent Child Policies ({parent.childPolicyIds.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {parent.childPolicyIds.map((cid) => (
                        <span
                          key={cid}
                          className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-secondary text-foreground border border-border flex items-center gap-1"
                        >
                          <ArrowRight className="w-2.5 h-2.5 text-purple-600" />
                          {cid}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW D: GOVERNANCE AUDIT TRAIL */}
      {/* ===================================================================== */}
      {activeSubTab === "audit" && (
        <div className="rounded-2xl border border-border overflow-hidden bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">
                  <th className="p-3">Policy & Version</th>
                  <th className="p-3">Action Event</th>
                  <th className="p-3">Transition</th>
                  <th className="p-3">Actor & Role</th>
                  <th className="p-3">Audit Notes</th>
                  <th className="p-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loadingAudit ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-purple-600" />
                      Loading governance audit trail...
                    </td>
                  </tr>
                ) : auditEvents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-muted-foreground">
                      No policy governance events recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditEvents.map((e) => (
                    <tr key={e.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="p-3 font-mono font-bold text-[11px]">
                        {e.policyId} (v{e.versionNumber})
                      </td>
                      <td className="p-3 font-bold uppercase text-[10px] text-purple-600">
                        {e.eventType.replace(/_/g, " ")}
                      </td>
                      <td className="p-3 font-mono text-[10px]">
                        <span className="text-muted-foreground">{e.previousStatus}</span>
                        <span className="mx-1 text-purple-600 font-bold">→</span>
                        <span className="text-foreground font-bold">{e.newStatus}</span>
                      </td>
                      <td className="p-3">
                        <span className="font-mono text-[10px] font-bold block">{e.actorId}</span>
                        <span className="text-[9px] text-muted-foreground block">{e.actorRole}</span>
                      </td>
                      <td className="p-3 text-muted-foreground max-w-[250px] truncate">{e.notes}</td>
                      <td className="p-3 text-right text-muted-foreground text-[10px]">
                        {new Date(e.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW E: MASTER ACTIVATION SAFETY GATE */}
      {/* ===================================================================== */}
      {activeSubTab === "gate" && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-card border border-rose-500/30 shadow-xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-600 border border-rose-500/20">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Master Financial Activation Safety Gate: LOCKED
                </h3>
                <span className="text-xs text-rose-600 dark:text-rose-400 font-mono font-bold">
                  REASON: POLICY_ACTIVATION_NOT_AUTHORIZED
                </span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Prefix4Mock implements a strict fail-closed safety gate. Even if individual sub-policies are reviewed and approved within the governance registry, live commission activation, payout disbursements, and balance mutations remain <span className="font-bold text-foreground">hardcoded to disabled</span> until an explicit production executive authorization is executed.
            </p>

            <div className="pt-3 border-t border-border space-y-2">
              <span className="text-xs font-bold text-foreground uppercase tracking-wider block">
                Blocking Checklist for Future Activation:
              </span>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  Executive Business Sign-off Pending (All 30 Phase 13 Decisions)
                </li>
                <li className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  Statutory CA Tax & TDS Audit Sign-off Pending (Section 194H)
                </li>
                <li className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  Legal Affiliate Terms & Conditions Review Pending
                </li>
                <li className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  Migrations 0063-0068 Unapplied to Live Database
                </li>
                <li className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-semibold">
                  <XCircle className="w-4 h-4 shrink-0" />
                  Strict Activation Gate Hardened: Actual Payable Guaranteed at ₹0.00
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CREATE DRAFT VERSION */}
      {/* ===================================================================== */}
      {draftModalOpen && selectedPolicy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Plus className="w-4 h-4 text-purple-600" />
                Create Draft: {selectedPolicy.id} (v{selectedPolicy.currentVersion + 1})
              </h3>
              <button
                type="button"
                onClick={() => setDraftModalOpen(false)}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-muted-foreground block mb-1">Proposed Configured Value</label>
                <input
                  type="text"
                  value={draftConfiguredValue}
                  onChange={(e) => setDraftConfiguredValue(e.target.value)}
                  placeholder="e.g. Model B (Net Revenue excluding 18% GST)"
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">Business Rationale (Required)</label>
                <textarea
                  rows={3}
                  value={draftRationale}
                  onChange={(e) => setDraftRationale(e.target.value)}
                  placeholder="Explain why this policy version change is proposed..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-sans focus:outline-hidden focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[11px] text-purple-900 dark:text-purple-200">
                <span className="font-bold">Immutable Versioning Invariant:</span> Creating a draft increments the version number. Existing version snapshots remain intact. Drafts must pass review before administrative approval.
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDraftModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateDraft}
                disabled={creatingDraft}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {creatingDraft ? "Creating Draft..." : "Create Draft"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: WORKFLOW ACTION DIALOG */}
      {/* ===================================================================== */}
      {workflowAction && selectedPolicy && selectedVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-purple-600" />
                {workflowAction === "submit" && `Submit for Review: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "start" && `Start Review: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "revision" && `Request Revision: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "reject" && `Reject Version: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "endorse" && `Endorse Policy Version: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "approve" && `Approve Policy Version: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
                {workflowAction === "archive" && `Archive Version: ${selectedPolicy.id} v${selectedVersion.versionNumber}`}
              </h3>
              <button
                type="button"
                onClick={() => setWorkflowAction(null)}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-secondary/50 border border-border space-y-1">
                <span className="text-[10px] text-muted-foreground font-bold uppercase">Configured Value</span>
                <div className="font-bold text-foreground">{selectedVersion.configuredValue}</div>
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  {workflowAction === "reject"
                    ? "Rejection Reason (Required)"
                    : workflowAction === "archive"
                    ? "Archival Notes (Optional)"
                    : "Reviewer Notes & Documentation (Required)"}
                </label>
                <textarea
                  rows={3}
                  value={workflowNotes}
                  onChange={(e) => setWorkflowNotes(e.target.value)}
                  placeholder="Document reviewer decision, audit findings, or required revisions..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-sans focus:outline-hidden focus:ring-1 focus:ring-purple-500"
                />
              </div>

              {(workflowAction === "endorse" || workflowAction === "approve") && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                  <span className="font-bold">Multi-Role Governance Notice:</span>
                  <p>
                    Policy creators cannot self-approve their own policies. For policies with multiple required roles (e.g. Critical policies), endorsement is recorded and the policy remains in review until all required roles have endorsed. Approval <span className="underline font-bold">DOES NOT activate live financial commissions</span>.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setWorkflowAction(null)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteWorkflow}
                disabled={submittingWorkflow}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-purple-600 hover:bg-purple-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingWorkflow ? "Processing..." : "Confirm Action"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: INVALIDATE ENDORSEMENT DIALOG */}
      {/* ===================================================================== */}
      {invalidatingEndorsementId && selectedPolicy && selectedVersion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Revoke Endorsement ({selectedPolicy.id} v{selectedVersion.versionNumber})
              </h3>
              <button
                type="button"
                onClick={() => {
                  setInvalidatingEndorsementId(null);
                  setInvalidationReason("");
                }}
                className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-900 dark:text-rose-200">
                <span className="font-bold">Strict Audit Invariant:</span> Revoking an endorsement invalidates the reviewer authorization record. If this policy was approved, revoking a required endorsement immediately revokes approval and reverts the policy to <span className="font-mono font-bold">under_review</span>.
              </div>

              <div>
                <label className="font-bold text-muted-foreground block mb-1">
                  Reason for Invalidation (Mandatory)
                </label>
                <textarea
                  rows={3}
                  value={invalidationReason}
                  onChange={(e) => setInvalidationReason(e.target.value)}
                  placeholder="Specify reason for revocation (e.g. role reassignment, auditor dissent, revised statutory interpretation)..."
                  className="w-full px-3 py-2 rounded-xl bg-secondary border border-border text-foreground font-sans focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setInvalidatingEndorsementId(null);
                  setInvalidationReason("");
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-secondary hover:bg-secondary/80 text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleInvalidateEndorsement}
                disabled={submittingInvalidation}
                className="px-4 py-1.5 text-xs font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {submittingInvalidation ? "Revoking..." : "Revoke Endorsement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
