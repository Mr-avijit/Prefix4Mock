import React from "react";
import MockExecuteClient from "@/components/dashboard/student/mock/MockExecuteClient";

export default async function AspirantExecutePage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  return <MockExecuteClient sessionId={sessionId} role="aspirant" />;
}
