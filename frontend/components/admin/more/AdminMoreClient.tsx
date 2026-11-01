"use client";

import React from "react";
import { Ticket, CreditCard, FileText, Cpu } from "lucide-react";
import GradientCard from "@/components/ui/gradient-card";

export default function AdminMoreClient() {
  return (
    <div className="space-y-6">
      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Card 1: Coupon Management */}
        <GradientCard
          title="Coupon Management"
          description="Create and manage promotional discount coupons, set validity rules and usage limit thresholds."
          href="/admin/coupons"
          badge="Admin Tool"
          badgeColor="amber"
          icon={Ticket}
          colorTheme="amber"
        />

        {/* Card 2: Subscription Management */}
        <GradientCard
          title="Subscription Management"
          description="Orchestrate pricing tiers, duration, permissions, and monitor active user subscription lifecycles."
          href="/admin/subscriptions"
          badge="Admin Tool"
          badgeColor="purple"
          icon={CreditCard}
          colorTheme="purple"
        />

        {/* Card 3: School Management */}
        <GradientCard
          title="School Management"
          description="Oversee and manage school records, district/block classifications, and administrative directory data."
          href="/admin/content"
          badge="Admin Tool"
          badgeColor="blue"
          icon={FileText}
          colorTheme="blue"
        />

        {/* Card 4: Driver Management */}
        <GradientCard
          title="Driver Management"
          description="Configure active adapters and switch active providers for Storage, Queue, AI, Cache, Payment, and Notification."
          href="/admin/drivers"
          badge="Admin Tool"
          badgeColor="emerald"
          icon={Cpu}
          colorTheme="emerald"
        />
      </div>
    </div>
  );
}
