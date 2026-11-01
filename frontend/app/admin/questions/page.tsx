import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import QuestionBankClient from "@/components/admin/question-bank/QuestionBankClient";

export default function AdminQuestionsPage() {
  return (
    <PageContainer>
      <QuestionBankClient role="admin" />
    </PageContainer>
  );
}
