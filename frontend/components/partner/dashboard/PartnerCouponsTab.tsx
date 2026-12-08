"use client";

import React from "react";
import CouponManagementPage from "../coupons/CouponManagementPage";
import type { PartnerOverviewSectionLoading } from "../overview/PartnerOverviewPage";
import type { PartnerCouponData, PartnerPerformanceSummaryData } from "./types";

export interface PartnerCouponsTabProps {
  coupons: PartnerCouponData[];
  performanceSummary?: PartnerPerformanceSummaryData | null;
  sectionLoading?: PartnerOverviewSectionLoading;
  couponsError?: string | null;
  profileError?: string | null;
  errorStatus?: number | null;
  isSchemaSafeMode?: boolean;
  schemaMessage?: string | null;
  onCopyCode: (code: string) => void;
  onCopyMessage: (coupon: PartnerCouponData) => void;
  onNativeShare: (coupon: PartnerCouponData) => void;
  onViewDetails: (coupon: PartnerCouponData) => void;
  onCopyText?: (text: string) => Promise<void>;
  onRetryAll?: () => void;
  onSignInAgain?: () => void;
  copiedCode: string | null;
}

export default function PartnerCouponsTab(props: PartnerCouponsTabProps) {
  return <CouponManagementPage {...props} />;
}
