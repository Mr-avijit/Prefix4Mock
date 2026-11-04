import React from "react";
import PageContainer from "@/components/dashboard/layout/PageContainer";
import QuestionBankClient from "@/components/admin/question-bank/QuestionBankClient";

export default function ExpertQuestionsPage() {
  return (
    <PageContainer>
      <QuestionBankClient role="expert" />
    </PageContainer>
  );
}

