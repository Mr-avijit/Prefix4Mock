"use client";

import React, { useState, useEffect } from "react";
import toast from "react-hot-toast";

import { PremiumInput, PremiumSelect } from "@/components/ui/premium-input";
import StudentFormFields from "../forms/StudentFormFields";
import AspirantFormFields from "../forms/AspirantFormFields";
import ExpertFormFields from "../forms/ExpertFormFields";

import WizardProgress from "../wizard/WizardProgress";
import WizardStep from "../wizard/WizardStep";
import WizardNavigation from "../wizard/WizardNavigation";
import UserReviewStep from "../wizard/UserReviewStep";

interface UserFormWizardProps {
  role: "student" | "aspirant" | "expert";
  mode: "create" | "edit";
  user: any;
  filterOptions: any;
  onSubmit: (data: any) => Promise<void>;
  isSubmitting: boolean;
  onCancel: () => void;
  setIsDirty: (dirty: boolean) => void;
}

export default function UserFormWizard({
  role,
  mode,
  user,
  filterOptions,
  onSubmit,
  isSubmitting,
  onCancel,
  setIsDirty
}: UserFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 4;

  // --- FORM FIELDS STATE ---
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState("Male");
  const [accountStatus, setAccountStatus] = useState("active");
  const [password, setPassword] = useState("");

  // Student details
  const [schoolName, setSchoolName] = useState("");
  const [boardId, setBoardId] = useState("");
  const [classId, setClassId] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [targetAcademicYear, setTargetAcademicYear] = useState(new Date().getFullYear().toString());

  // Aspirant details
  const [targetExamId, setTargetExamId] = useState("");
  const [targetYear, setTargetYear] = useState(new Date().getFullYear());
  const [preparationLevel, setPreparationLevel] = useState("intermediate");

  // Expert details
  const [designation, setDesignation] = useState("");
  const [qualification, setQualification] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [teachingLanguagesString, setTeachingLanguagesString] = useState("English, Hindi");
  const [experienceYears, setExperienceYears] = useState(0);
  const [verificationStatus, setVerificationStatus] = useState("pending");

  // --- VALIDATION ERROR STATE ---
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Populate data on edit mode
  useEffect(() => {
    if (user) {
      setEmail(user.email || "");
      setPhone(user.phone || "");
      setFirstName(user.profile?.first_name || "");
      setLastName(user.profile?.last_name || "");
      setDisplayName(user.profile?.display_name || "");
      setGender(user.profile?.gender || "Male");
      setAccountStatus(user.account_status || "active");
      setPassword("");

      if (role === "student" && user.student_profile) {
        setSchoolName(user.student_profile.school_name || "");
        setBoardId(user.student_profile.board_id || "");
        setClassId(user.student_profile.class_id || "");
        setRollNumber(user.student_profile.roll_number || "");
        setTargetAcademicYear(user.student_profile.target_academic_year || new Date().getFullYear().toString());
      } else if (role === "aspirant" && user.aspirant_profile) {
        setTargetExamId(user.aspirant_profile.target_exam_id || "");
        setTargetYear(user.aspirant_profile.target_year || new Date().getFullYear());
        setPreparationLevel(user.aspirant_profile.preparation_level || "intermediate");
      } else if (role === "expert" && user.expert_profile) {
        setDesignation(user.expert_profile.designation || "");
        setQualification(user.expert_profile.qualification || "");
        setSpecialization(user.expert_profile.specialization || "");
        setExperienceYears(user.expert_profile.experience_years || 0);
        setVerificationStatus(user.expert_profile.verification_status || "pending");
        
        const langs = user.expert_profile.teaching_languages;
        if (Array.isArray(langs)) {
          setTeachingLanguagesString(langs.join(", "));
        } else {
          setTeachingLanguagesString(String(langs || ""));
        }
      }
    }
  }, [user, role]);

  // --- DIRTY FLAG TRACKER ---
  useEffect(() => {
    let dirty = false;
    if (mode === "create") {
      // Any text in inputs means dirty
      dirty = !!(
        email || phone || firstName || lastName || displayName || password ||
        schoolName || boardId || classId || rollNumber ||
        targetExamId || designation || qualification || specialization
      );
    } else if (user) {
      // Compare current states with original user states
      const compareLangs = () => {
        const originalLangs = Array.isArray(user.expert_profile?.teaching_languages) 
          ? user.expert_profile.teaching_languages.join(", ") 
          : String(user.expert_profile?.teaching_languages || "");
        return teachingLanguagesString !== originalLangs;
      };

      dirty = 
        email !== (user.email || "") ||
        phone !== (user.phone || "") ||
        firstName !== (user.profile?.first_name || "") ||
        lastName !== (user.profile?.last_name || "") ||
        displayName !== (user.profile?.display_name || "") ||
        gender !== (user.profile?.gender || "Male") ||
        accountStatus !== (user.account_status || "active") ||
        (role === "student" && (
          schoolName !== (user.student_profile?.school_name || "") ||
          boardId !== (user.student_profile?.board_id || "") ||
          classId !== (user.student_profile?.class_id || "") ||
          rollNumber !== (user.student_profile?.roll_number || "") ||
          targetAcademicYear !== (user.student_profile?.target_academic_year || "")
        )) ||
        (role === "aspirant" && (
          targetExamId !== (user.aspirant_profile?.target_exam_id || "") ||
          targetYear !== (user.aspirant_profile?.target_year || new Date().getFullYear()) ||
          preparationLevel !== (user.aspirant_profile?.preparation_level || "intermediate")
        )) ||
        (role === "expert" && (
          designation !== (user.expert_profile?.designation || "") ||
          qualification !== (user.expert_profile?.qualification || "") ||
          specialization !== (user.expert_profile?.specialization || "") ||
          experienceYears !== (user.expert_profile?.experience_years || 0) ||
          verificationStatus !== (user.expert_profile?.verification_status || "pending") ||
          compareLangs()
        ));
    }
    setIsDirty(dirty);
  }, [
    email, phone, firstName, lastName, displayName, gender, accountStatus, password,
    schoolName, boardId, classId, rollNumber, targetAcademicYear,
    targetExamId, targetYear, preparationLevel,
    designation, qualification, specialization, teachingLanguagesString, experienceYears, verificationStatus,
    mode, user, role
  ]);

  // --- STEP VALIDATION ---
  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (step === 1) {
      if (!email || email.trim() === "") {
        newErrors.email = "Email address is required.";
      } else if (!/\S+@\S+\.\S+/.test(email)) {
        newErrors.email = "Please enter a valid email address.";
      }
      
      if (mode === "create") {
        if (!password) {
          newErrors.password = "Password is required.";
        } else if (password.length < 6) {
          newErrors.password = "Password must be at least 6 characters.";
        }
      }
    } else if (step === 2) {
      if (!firstName || firstName.trim() === "") {
        newErrors.firstName = "First name is required.";
      }
      if (!lastName || lastName.trim() === "") {
        newErrors.lastName = "Last name is required.";
      }
    } else if (step === 3) {
      if (role === "student") {
        if (!schoolName || schoolName.trim() === "") {
          newErrors.schoolName = "School or institution name is required.";
        }
      } else if (role === "aspirant") {
        if (!targetExamId) {
          newErrors.targetExam = "Please select a target exam.";
        }
      } else if (role === "expert") {
        if (!designation || designation.trim() === "") {
          newErrors.designation = "Designation is required.";
        }
        if (!qualification || qualification.trim() === "") {
          newErrors.qualification = "Qualification is required.";
        }
        if (!specialization || specialization.trim() === "") {
          newErrors.specialization = "Specialization area is required.";
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(totalSteps, prev + 1));
    } else {
      toast.error("Please resolve validation errors before continuing.");
    }
  };

  const handleBack = () => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(currentStep)) {
      toast.error("Form validation failed.");
      return;
    }

    const payload: any = {
      email,
      phone: phone || null,
      first_name: firstName,
      last_name: lastName,
      display_name: displayName || `${firstName} ${lastName}`.trim(),
      gender,
      account_status: accountStatus,
    };

    if (mode === "create") {
      payload.password = password || "Prefix123!@#";
    }

    if (role === "student") {
      payload.school_name = schoolName;
      payload.board_id = boardId || null;
      payload.class_id = classId || null;
      payload.roll_number = rollNumber || null;
      payload.target_academic_year = targetAcademicYear;
    } else if (role === "aspirant") {
      payload.target_exam_id = targetExamId || null;
      payload.target_year = Number(targetYear);
      payload.preparation_level = preparationLevel;
    } else if (role === "expert") {
      payload.designation = designation;
      payload.qualification = qualification;
      payload.specialization = specialization;
      payload.experience_years = Number(experienceYears);
      payload.teaching_languages = teachingLanguagesString
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s !== "");
      payload.verification_status = verificationStatus;
    }

    onSubmit(payload);
  };

  // Get names for review lookup
  const getLookupNames = () => {
    const selectedBoard = filterOptions.boards.find((b: any) => b.id === boardId);
    const selectedClass = filterOptions.classes.find((c: any) => c.id === classId);
    const selectedExam = filterOptions.exams.find((e: any) => e.id === targetExamId);

    return {
      boardName: selectedBoard?.name || "Unassigned",
      className: selectedClass?.name || "Unassigned",
      examName: selectedExam?.name || "Unassigned"
    };
  };

  return (
    <form onSubmit={handleSubmit} className="flex-1 flex flex-col h-full min-h-[380px]">
      
      {/* Progress Indicators */}
      <WizardProgress
        currentStep={currentStep}
        totalSteps={totalSteps}
        steps={["Account", "Profile", "Role Details", "Review"]}
      />

      {/* Steps Content Area */}
      <div className="flex-1 min-h-0 py-3 overflow-y-auto no-scrollbar">
        
        {/* STEP 1: ACCOUNT CREDENTIALS */}
        <WizardStep isActive={currentStep === 1}>
          <div className="space-y-4">
            <PremiumInput
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors({ ...errors, email: "" });
              }}
              error={errors.email}
              disabled={isSubmitting}
              required
            />
            
            <PremiumInput
              label="Phone Number"
              type="tel"
              value={phone}
              placeholder="+91..."
              onChange={(e) => setPhone(e.target.value)}
              disabled={isSubmitting}
            />

            {mode === "create" && (
              <PremiumInput
                label="Password"
                type="password"
                value={password}
                placeholder="Minimum 6 characters"
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password) setErrors({ ...errors, password: "" });
                }}
                error={errors.password}
                disabled={isSubmitting}
                required
              />
            )}
          </div>
        </WizardStep>

        {/* STEP 2: PROFILE DETAILS */}
        <WizardStep isActive={currentStep === 2}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumInput
                label="First Name"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (errors.firstName) setErrors({ ...errors, firstName: "" });
                }}
                error={errors.firstName}
                disabled={isSubmitting}
                required
              />
              <PremiumInput
                label="Last Name"
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (errors.lastName) setErrors({ ...errors, lastName: "" });
                }}
                error={errors.lastName}
                disabled={isSubmitting}
                required
              />
            </div>

            <PremiumInput
              label="Display Name"
              value={displayName}
              placeholder="e.g. Rahul Karmakar"
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={isSubmitting}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumSelect
                label="Gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                disabled={isSubmitting}
                options={[
                  { value: "Male", label: "Male" },
                  { value: "Female", label: "Female" },
                  { value: "Other", label: "Other" }
                ]}
              />

              <PremiumSelect
                label="Account Status"
                value={accountStatus}
                onChange={(e) => setAccountStatus(e.target.value)}
                disabled={isSubmitting}
                options={[
                  { value: "active", label: "Active" },
                  { value: "pending", label: "Pending" },
                  { value: "suspended", label: "Suspended" },
                  { value: "blocked", label: "Blocked" }
                ]}
              />
            </div>
          </div>
        </WizardStep>

        {/* STEP 3: ROLE DETAILS */}
        <WizardStep isActive={currentStep === 3}>
          {role === "student" && (
            <StudentFormFields
              schoolName={schoolName}
              setSchoolName={setSchoolName}
              boardId={boardId}
              setBoardId={setBoardId}
              classId={classId}
              setClassId={setClassId}
              rollNumber={rollNumber}
              setRollNumber={setRollNumber}
              targetAcademicYear={targetAcademicYear}
              setTargetAcademicYear={setTargetAcademicYear}
              classes={filterOptions.classes}
              boards={filterOptions.boards}
              disabled={isSubmitting}
            />
          )}

          {role === "aspirant" && (
            <AspirantFormFields
              targetExamId={targetExamId}
              setTargetExamId={setTargetExamId}
              targetYear={targetYear}
              setTargetYear={setTargetYear}
              preparationLevel={preparationLevel}
              setPreparationLevel={setPreparationLevel}
              exams={filterOptions.exams}
              disabled={isSubmitting}
            />
          )}

          {role === "expert" && (
            <ExpertFormFields
              designation={designation}
              setDesignation={setDesignation}
              experienceYears={experienceYears}
              setExperienceYears={setExperienceYears}
              qualification={qualification}
              setQualification={setQualification}
              specialization={specialization}
              setSpecialization={setSpecialization}
              teachingLanguagesString={teachingLanguagesString}
              setTeachingLanguagesString={setTeachingLanguagesString}
              disabled={isSubmitting}
            />
          )}
        </WizardStep>

        {/* STEP 4: REVIEW STEP */}
        <WizardStep isActive={currentStep === 4}>
          <UserReviewStep
            role={role}
            formData={{
              first_name: firstName,
              last_name: lastName,
              display_name: displayName || `${firstName} ${lastName}`.trim(),
              email,
              phone: phone || "None",
              gender,
              account_status: accountStatus,
              school_name: schoolName,
              roll_number: rollNumber || "None",
              target_academic_year: targetAcademicYear,
              target_year: targetYear,
              preparation_level: preparationLevel,
              designation,
              experience_years: experienceYears,
              qualification,
              specialization,
              teaching_languages: teachingLanguagesString,
              verification_status: verificationStatus
            }}
            lookupNames={getLookupNames()}
          />
        </WizardStep>

      </div>

      {/* Navigation Footer */}
      <WizardNavigation
        currentStep={currentStep}
        totalSteps={totalSteps}
        onNext={handleNext}
        onBack={handleBack}
        onCancel={onCancel}
        isSubmitting={isSubmitting}
        role={role}
        mode={mode}
      />

    </form>
  );
}
