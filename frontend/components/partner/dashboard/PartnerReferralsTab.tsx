"use client";

import React from "react";
import ReferralManagementPage from "../referrals/ReferralManagementPage";
import type { PartnerOverviewSectionLoading } from "../overview/PartnerOverviewPage";
import type {
  PartnerProfileData,
  PartnerCouponData,
  PartnerPerformanceSummaryData,
} from "./types";
import type {
  ReferralIdentityResponse,
  ReferralPartnerMetricsResponse,
} from "@/lib/services/referral.service";

export interface PartnerReferralsTabProps {
  partner: PartnerProfileData | null;
  coupons: PartnerCouponData[];
  performanceSummary?: PartnerPerformanceSummaryData | null;
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onCopyText?: (text: string) => Promise<void>;
  copiedCode: string | null;
  referralIdentity?: ReferralIdentityResponse | null;
  partnerReferrals?: ReferralPartnerMetricsResponse | null;
  sectionLoading?: PartnerOverviewSectionLoading;
  referralsLoading?: boolean;
  referralsError?: string | null;
  referralIdentityError?: string | null;
  profileError?: string | null;
  errorStatus?: number | null;
  isSchemaSafeMode?: boolean;
  schemaMessage?: string | null;
  onReferralPageChange?: (page: number) => void;
  onRetryReferrals?: () => void;
  onRetryAll?: () => void;
  onSignInAgain?: () => void;
}

export default function PartnerReferralsTab(props: PartnerReferralsTabProps) {
  return <ReferralManagementPage {...props} />;
}
