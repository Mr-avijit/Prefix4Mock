"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface WizardNavigationProps {
  currentStep: number;
  totalSteps: number;
  onNext: () => void;
  onBack: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
  role: "student" | "aspirant" | "expert";
  mode: "create" | "edit";
}

export default function WizardNavigation({
  currentStep,
  totalSteps,
  onNext,
  onBack,
  onCancel,
  isSubmitting,
  role,
  mode
}: WizardNavigationProps) {
  const isFirstStep = currentStep === 1;
  const isLastStep = currentStep === totalSteps;

  const getSubmitLabel = () => {
    if (mode === "edit") return "Save Changes";
    const roleCapitalized = role.charAt(0).toUpperCase() + role.slice(1);
    return `Create ${roleCapitalized}`;
  };

  return (
    <div className="pt-4 border-t border-border dark:border-slate-800/80 mt-auto flex items-center justify-between gap-3">
      {/* Left button: Cancel or Back */}
      {isFirstStep ? (
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
          className="cursor-pointer font-semibold"
        >
          Cancel
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isSubmitting}
          className="cursor-pointer font-semibold"
        >
          Back
        </Button>
      )}

      {/* Right button: Next or Create/Save */}
      {isLastStep ? (
        <Button
          type="submit"
          disabled={isSubmitting}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer px-5"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {mode === "edit" ? "Saving..." : "Creating..."}
            </>
          ) : (
            getSubmitLabel()
          )}
        </Button>
      ) : (
        <Button
          type="button"
          onClick={onNext}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer px-5"
        >
          Next
        </Button>
      )}
    </div>
  );
}
