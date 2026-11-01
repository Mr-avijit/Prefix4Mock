// app/aspirant/billing/page.tsx
import React from 'react';
import BillingClient from '@/components/dashboard/billing/BillingClient';
import PageContainer from '@/components/dashboard/layout/PageContainer';

export const metadata = {
  title: 'My Subscriptions | Prefix4Mock',
  description: 'Manage your active subscription plan, billing details, payments history, and download tax invoices.',
};

export default function AspirantBillingPage() {
  return (
    <PageContainer>
      <div className="space-y-6 w-full">
        <div className="flex flex-col gap-1 pb-4">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            My Subscriptions
          </h1>
        </div>

        <BillingClient role="aspirant" />
      </div>
    </PageContainer>
  );
}

