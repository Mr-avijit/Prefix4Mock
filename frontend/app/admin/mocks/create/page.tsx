'use client';

import React from 'react';
import LiveMockBuilder from '@/components/admin/mocks/builder/LiveMockBuilder';

export default function AdminCreateMockPage() {
  return (
    <div className="p-6">
      <LiveMockBuilder role="admin" />
    </div>
  );
}
