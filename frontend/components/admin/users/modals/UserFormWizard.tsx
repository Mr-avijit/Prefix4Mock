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
import { getUserById } from "@/lib/actions/users";
import { Loader2 } from "lucide-react";

interface UserFormWizardProps {
  role: "student" | "aspirant" | "expert";
  mode: "create" | "edit";
  user?: any;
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
  setIsDirty,
}: UserFormWizardProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const totalSteps = 4;
  const [isLoadingFullUser, setIsLoadingFullUser] = useState(false);

  // --- FORM FIELDS STATE ---
  // Identity & Contact (Step 1) - PASSWORD REMOVED ENTIRELY
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [accountStatus, setAccountStatus] = useState("active");

  // Personal & Address (Step 2)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState("Male");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [state, setState] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [block, setBlock] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [addressLine, setAddressLine] = useState("");

  // Student details (Step 3)
  const [schoolName, setSchoolName] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [boardId, setBoardId] = useState("");
  const [classId, setClassId] = useState("");
  const [stream, setStream] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [targetAcademicYear, setTargetAcademicYear] = useState(new Date().getFullYear().toString());

  // Aspirant details (Step 3)
  const [targetExamId, setTargetExamId] = useState("");
  const [targetYear, setTargetYear] = useState(new Date().getFullYear());
  const [preparationLevel, setPreparationLevel] = useState("intermediate");
  const [preparationMode, setPreparationMode] = useState("self_study");

  // Expert details (Step 3)
  const [designation, setDesignation] = useState("");
  const [qualification, setQualification] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [teachingLanguagesString, setTeachingLanguagesString] = useState("English, Hindi");
  const [experienceYears, setExperienceYears] = useState(0);
  const [verificationStatus, setVerificationStatus] = useState("pending");

  // --- VALIDATION ERROR STATE ---
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Populate data on edit mode, fetching complete user details if needed
  useEffect(() => {
    if (user && mode === "edit") {
      setEmail(user.email || "");
      setPhone(user.phone || "");
      setFirstName(user.profile?.first_name || "");
      setLastName(user.profile?.last_name || "");
      setDisplayName(user.profile?.display_name || "");
      setGender(user.profile?.gender || "Male");
      setAccountStatus(user.account_status || "active");

      // Populate known fields from user list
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
      }

      // If address or school_id is missing, fetch full user profile from backend
      if (user.id) {
        setIsLoadingFullUser(true);
        getUserById(user.id)
          .then((res) => {
            if (res.success && res.user) {
              const u = res.user;
              setEmail(u.email || "");
              setPhone(u.phone || "");
              setAccountStatus(u.account_status || "active");
              setFirstName(u.profile?.first_name || "");
              setLastName(u.profile?.last_name || "");
              setDisplayName(u.profile?.display_name || "");
              setGender(u.profile?.gender || "Male");
              setDateOfBirth(u.profile?.date_of_birth || "");
              setState(u.profile?.state || "");
              setDistrict(u.profile?.district || "");
              setCity(u.profile?.city || "");
              setBlock(u.profile?.block || "");
              setPostalCode(u.profile?.postal_code || "");
              setAddressLine(u.profile?.address_line || "");

              if (role === "student" && u.student_profile) {
                setSchoolName(u.student_profile.school_name || "");
                setSchoolId(u.student_profile.school_id || "");
                setBoardId(u.student_profile.board_id || "");
                setClassId(u.student_profile.class_id || "");
                setStream(u.student_profile.stream || "");
                setRollNumber(u.student_profile.roll_number || "");
                setTargetAcademicYear(u.student_profile.target_academic_year || new Date().getFullYear().toString());
              } else if (role === "aspirant" && u.aspirant_profile) {
                setTargetExamId(u.aspirant_profile.target_exam_id || "");
                setTargetYear(u.aspirant_profile.target_year || new Date().getFullYear());
                setPreparationLevel(u.aspirant_profile.preparation_level || "intermediate");
                setPreparationMode(u.aspirant_profile.preparation_mode || "self_study");
              } else if (role === "expert" && u.expert_profile) {
                setDesignation(u.expert_profile.designation || "");
                setQualification(u.expert_profile.qualification || "");
                setSpecialization(u.expert_profile.specialization || "");
                setExperienceYears(u.expert_profile.experience_years || 0);
                setVerificationStatus(u.expert_profile.verification_status || "pending");
                const langs = u.expert_profile.teaching_languages;
                setTeachingLanguagesString(Array.isArray(langs) ? langs.join(", ") : String(langs || ""));
              }
            }
          })
          .catch((err) => console.error("[UserFormWizard] Failed to load full user details:", err))
          .finally(() => setIsLoadingFullUser(false));
      }
    }
  }, [user?.id, mode, role]);

  // --- DIRTY FLAG TRACKER ---
  useEffect(() => {
    let dirty = false;
    if (mode === "create") {
      dirty = !!(
        email || phone || firstName || lastName || displayName ||
        state || district || city || addressLine ||
        schoolName || boardId || classId || rollNumber ||
        targetExamId || designation || qualification || specialization
      );
    } else if (user) {
      dirty =
        email !== (user.email || "") ||
        phone !== (user.phone || "") ||
        firstName !== (user.profile?.first_name || "") ||
        lastName !== (user.profile?.last_name || "") ||
        displayName !== (user.profile?.display_name || "") ||
        gender !== (user.profile?.gender || "Male") ||
        accountStatus !== (user.account_status || "active");
    }
    setIsDirty(dirty);
  }, [
    email, phone, firstName, lastName, displayName, gender, accountStatus,
    dateOfBirth, state, district, city, block, postalCode, addressLine,
    schoolName, schoolId, boardId, classId, stream, rollNumber, targetAcademicYear,
    targetExamId, targetYear, preparationLevel, preparationMode,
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
          newErrors.targetExam = "Please select a target examination.";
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
      setCurrentStep((prev) => Math.min(totalSteps, prev + 1));
    } else {
      toast.error("Please resolve validation errors before continuing.");
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStep(currentStep)) {
      toast.error("Form validation failed.");
      return;
    }

    if (dateOfBirth) {
      const today = new Date().toISOString().split("T")[0];
      if (dateOfBirth > today) {
        toast.error("Date of birth cannot be in the future");
        return;
      }
    }

    // Build complete payload
    const payload: any = {
      role,
      email: email.trim().toLowerCase(),
      phone: phone?.trim() || null,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      display_name: displayName.trim() || `${firstName} ${lastName}`.trim(),
      gender,
      date_of_birth: dateOfBirth || null,
      account_status: accountStatus,
      // Address & Location
      country: "India",
      state: state.trim() || null,
      district: district.trim() || null,
      city: city.trim() || null,
      block: block.trim() || null,
      postal_code: postalCode.trim() || null,
      address_line: addressLine.trim() || null,
    };

    if (role === "student") {
      payload.school_name = schoolName.trim();
      payload.school_id = schoolId || null;
      payload.board_id = boardId || null;
      payload.class_id = classId || null;
      payload.stream = stream || null;
      payload.roll_number = rollNumber.trim() || null;
      payload.target_academic_year = targetAcademicYear.trim() || new Date().getFullYear().toString();
    } else if (role === "aspirant") {
      payload.target_exam_id = targetExamId || null;
      payload.target_year = Number(targetYear);
      payload.preparation_level = preparationLevel;
      payload.preparation_mode = preparationMode;
    } else if (role === "expert") {
      payload.designation = designation.trim();
      payload.qualification = qualification.trim();
      payload.specialization = specialization.trim();
      payload.experience_years = Number(experienceYears);
      payload.teaching_languages = teachingLanguagesString
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s !== "");
      payload.verification_status = verificationStatus;
    }

    onSubmit(payload);
  };

  // Lookup names for review step
  const getLookupNames = () => {
    const selectedBoard = filterOptions?.boards?.find((b: any) => b.id === boardId);
    const selectedClass = filterOptions?.classes?.find((c: any) => c.id === classId);
    const selectedExam = filterOptions?.exams?.find((x: any) => x.id === targetExamId);

    return {
      boardName: selectedBoard?.name || boardId || "—",
      className: selectedClass?.name || classId || "—",
      examName: selectedExam?.name || targetExamId || "—",
    };
  };

  const formDataForReview = {
    first_name: firstName,
    last_name: lastName,
    display_name: displayName || `${firstName} ${lastName}`.trim(),
    email,
    phone,
    gender,
    date_of_birth: dateOfBirth,
    account_status: accountStatus,
    state,
    district,
    city,
    block,
    postal_code: postalCode,
    address_line: addressLine,
    school_name: schoolName,
    stream,
    roll_number: rollNumber,
    target_academic_year: targetAcademicYear,
    target_year: targetYear,
    preparation_level: preparationLevel,
    preparation_mode: preparationMode,
    designation,
    experience_years: experienceYears,
    qualification,
    specialization,
    teaching_languages: teachingLanguagesString.split(",").map((s) => s.trim()).filter(Boolean),
    verification_status: verificationStatus,
  };

  return (
    <div className="flex flex-col h-full max-h-[80vh]">
      {/* 1. Wizard Progress Steps */}
      <div className="pb-4 shrink-0">
        <WizardProgress
          currentStep={currentStep}
          totalSteps={totalSteps}
          steps={["Identity", "Personal & Location", `${role.charAt(0).toUpperCase() + role.slice(1)} Details`, "Review"]}
        />
      </div>

      {isLoadingFullUser && (
        <div className="py-2 px-3 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 text-xs flex items-center gap-2 rounded-lg mb-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading complete saved user profile...</span>
        </div>
      )}

      {/* 2. Step Form Containers */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto no-scrollbar space-y-4 py-1">
        {/* STEP 1: IDENTITY & CONTACT (PASSWORDLESS) */}
        <WizardStep isActive={currentStep === 1}>
          <div className="space-y-4">
            <PremiumInput
              label="Email Address"
              type="email"
              value={email}
              placeholder="user@example.com"
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors({ ...errors, email: "" });
              }}
              error={errors.email}
              disabled={isSubmitting || (mode === "edit" && false)}
              required
              helperText="Primary communication and passwordless authentication address."
            />

            <PremiumInput
              label="Phone Number"
              type="tel"
              value={phone}
              placeholder="+91 98765 43210"
              onChange={(e) => setPhone(e.target.value)}
              disabled={isSubmitting}
              helperText="Optional contact and SMS OTP verification number."
            />

            <PremiumSelect
              label="Account Status"
              value={accountStatus}
              onChange={(e) => setAccountStatus(e.target.value)}
              disabled={isSubmitting}
              options={[
                { value: "active", label: "Active (Full access)" },
                { value: "pending", label: "Pending (Under review)" },
                { value: "suspended", label: "Suspended (Temporary hold)" },
                { value: "blocked", label: "Blocked (Restricted)" },
              ]}
            />
          </div>
        </WizardStep>

        {/* STEP 2: PERSONAL & ADDRESS DETAILS */}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumInput
                label="Display Name"
                value={displayName}
                placeholder="e.g. Rahul Sen"
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={isSubmitting}
              />
              <PremiumSelect
                label="Gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                disabled={isSubmitting}
                options={[
                  { value: "Male", label: "Male" },
                  { value: "Female", label: "Female" },
                  { value: "Other", label: "Other" },
                ]}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumInput
                label="Date of Birth"
                type="date"
                value={dateOfBirth}
                max={new Date().toISOString().split("T")[0]}
                onChange={(e) => setDateOfBirth(e.target.value)}
                disabled={isSubmitting}
              />
              <PremiumInput
                label="State"
                value={state}
                placeholder="e.g. West Bengal"
                onChange={(e) => setState(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumInput
                label="District"
                value={district}
                placeholder="e.g. HOWRAH"
                onChange={(e) => setDistrict(e.target.value)}
                disabled={isSubmitting}
              />
              <PremiumInput
                label="City / Locality"
                value={city}
                placeholder="e.g. BAGNAN"
                onChange={(e) => setCity(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PremiumInput
                label="Block"
                value={block}
                placeholder="e.g. ANTILAY"
                onChange={(e) => setBlock(e.target.value)}
                disabled={isSubmitting}
              />
              <PremiumInput
                label="Postal / PIN Code"
                value={postalCode}
                placeholder="e.g. 711312"
                onChange={(e) => setPostalCode(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <PremiumInput
              label="Street / Address Line"
              value={addressLine}
              placeholder="e.g. ANTILA, BAGNAN, HOWRAH"
              onChange={(e) => setAddressLine(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </WizardStep>

        {/* STEP 3: ROLE DETAILS */}
        <WizardStep isActive={currentStep === 3}>
          {role === "student" && (
            <StudentFormFields
              schoolName={schoolName}
              setSchoolName={setSchoolName}
              schoolId={schoolId}
              setSchoolId={setSchoolId}
              boardId={boardId}
              setBoardId={setBoardId}
              classId={classId}
              setClassId={setClassId}
              stream={stream}
              setStream={setStream}
              rollNumber={rollNumber}
              setRollNumber={setRollNumber}
              targetAcademicYear={targetAcademicYear}
              setTargetAcademicYear={setTargetAcademicYear}
              classes={filterOptions?.classes || []}
              boards={filterOptions?.boards || []}
              disabled={isSubmitting}
              state={state}
              district={district}
              block={block}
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
              preparationMode={preparationMode}
              setPreparationMode={setPreparationMode}
              exams={filterOptions?.exams || []}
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
              verificationStatus={verificationStatus}
              setVerificationStatus={setVerificationStatus}
              disabled={isSubmitting}
            />
          )}
        </WizardStep>

        {/* STEP 4: REVIEW STEP */}
        <WizardStep isActive={currentStep === 4}>
          <UserReviewStep role={role} formData={formDataForReview} lookupNames={getLookupNames()} />
        </WizardStep>

        {/* 3. Wizard Bottom Navigation */}
        <div className="pt-3 border-t border-border dark:border-slate-800/80 mt-auto shrink-0">
          <WizardNavigation
            currentStep={currentStep}
            totalSteps={totalSteps}
            onBack={handleBack}
            onNext={handleNext}
            onCancel={onCancel}
            isSubmitting={isSubmitting}
            role={role}
            mode={mode}
          />
        </div>
      </form>
    </div>
  );
}
