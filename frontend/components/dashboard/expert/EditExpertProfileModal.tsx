"use client";

import React, { useState, useRef } from "react";
import { X, Upload, Loader2, User, Phone, Award, ShieldCheck, MapPin, Calendar, BookOpen, Clock, Link as LinkIcon } from "lucide-react";
import toast from "react-hot-toast";

interface EditExpertProfileModalProps {
  profile: any;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const SPECIALIZATIONS = [
  "Physics (NEET / JEE / K12)",
  "Chemistry (Organic / Inorganic / Physical)",
  "Mathematics & Calculus",
  "Biology & Life Sciences",
  "General Studies / Indian Polity & UPSC",
  "Quantitative Aptitude & Data Interpretation",
  "Logical Reasoning & Verbal Ability",
  "English Language & Pedagogy",
  "Computer Science & IT",
  "Current Affairs & General Awareness",
];

const LANGUAGES = ["English", "Hindi", "Bilingual (English + Hindi)", "Regional Languages"];

export default function EditExpertProfileModal({
  profile,
  isOpen,
  onClose,
  onSuccess,
}: EditExpertProfileModalProps) {
  const [displayName, setDisplayName] = useState(profile.display_name || profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [gender, setGender] = useState(profile.gender || "");
  const [dob, setDob] = useState(profile.date_of_birth || "");
  const [city, setCity] = useState(profile.city || "");
  const [state, setState] = useState(profile.state || "");
  const [postalCode, setPostalCode] = useState(profile.postal_code || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatar_url || null);

  // Expert specific details
  const [designation, setDesignation] = useState(profile.expert_profile?.designation || "Senior Content Author");
  const [qualification, setQualification] = useState(profile.expert_profile?.qualification || "M.Sc / B.Tech");
  const [specialization, setSpecialization] = useState(profile.expert_profile?.specialization || SPECIALIZATIONS[0]);
  const [experienceYears, setExperienceYears] = useState<number>(profile.expert_profile?.experience_years || 5);
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    profile.expert_profile?.teaching_languages?.length ? profile.expert_profile.teaching_languages : ["English"]
  );
  const [bio, setBio] = useState(profile.expert_profile?.bio || "");
  const [docUrl, setDocUrl] = useState(profile.expert_profile?.verification_document_url || "");

  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleLanguageToggle = (lang: string) => {
    if (selectedLanguages.includes(lang)) {
      if (selectedLanguages.length === 1) return;
      setSelectedLanguages((prev) => prev.filter((l) => l !== lang));
    } else {
      setSelectedLanguages((prev) => [...prev, lang]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be under 5MB");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/profile/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to upload image");
      }

      setAvatarUrl(data.avatar_url);
      toast.success("Profile image uploaded successfully");
    } catch (err: any) {
      toast.error(err.message || "Upload error occurred");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!displayName.trim()) {
      toast.error("Full Name is required");
      return;
    }

    if (dob) {
      const today = new Date().toISOString().split("T")[0];
      if (dob > today) {
        toast.error("Date of birth cannot be in the future");
        return;
      }
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          phone,
          gender,
          date_of_birth: dob || null,
          city,
          state,
          postal_code: postalCode,
          avatar_url: avatarUrl,
          
          designation,
          qualification,
          specialization,
          teaching_languages: selectedLanguages,
          experience_years: Number(experienceYears),
          bio,
          verification_document_url: docUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update profile");
      }

      toast.success("Profile updated successfully!");
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Error saving profile updates");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0b1329] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 animate-scale-in max-h-[90vh] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-650 dark:hover:text-slate-250 transition-colors"
        >
          <X size={20} />
        </button>

        <div className="mb-6">
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <User className="text-indigo-650 dark:text-indigo-400" />
            Edit Expert Profile
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Update your professional qualifications, experience, and designations.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Avatar Upload Block */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800/40">
            <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-indigo-600 flex items-center justify-center text-white font-bold text-xl shrink-0">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar Preview" className="w-full h-full object-cover" />
              ) : (
                <span>{displayName.slice(0, 2).toUpperCase()}</span>
              )}
              {isUploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-white" />
                </div>
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <h4 className="text-xs font-bold text-slate-750 dark:text-slate-200 uppercase tracking-wider">
                Profile Avatar Photo
              </h4>
              <p className="text-[10px] text-slate-500">
                Recommended 1:1 Aspect Ratio. Under 5MB files.
              </p>
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-indigo-650 hover:bg-indigo-550 text-white font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload size={12} />
                  Upload Photo
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(null)}
                    className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-550 text-red-500 hover:text-white border border-red-550/20 font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* Identity & Basic Info Section */}
          <div className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-650 dark:text-indigo-400 border-b border-indigo-500/10 pb-1">
              Identity & Contact
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                    placeholder="e.g. Rahul Sharma"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-905 border border-slate-202 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider block">
                  Mobile Phone
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 w-4 h-4 text-slate-450" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +91 98765 43210"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Gender
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-808 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                >
                  <option value="">Select Gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dob}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Expert Professional Info Section */}
          <div className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-655 dark:text-indigo-405 border-b border-indigo-500/10 pb-1">
              Professional Credentials
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Current Designation
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Senior Faculty / Author"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-905 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Highest Qualification
                </label>
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  placeholder="e.g. Ph.D Physics / M.Tech"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Subject Specialization
                </label>
                <select
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-905 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-808 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                >
                  {SPECIALIZATIONS.map((spec) => (
                    <option key={spec} value={spec}>
                      {spec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Authoring Experience (Years)
                </label>
                <div className="relative">
                  <Clock className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="number"
                    min="0"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider">
                  Authoring Languages
                </label>
                <div className="flex flex-wrap gap-2 pt-1">
                  {LANGUAGES.map((lang) => {
                    const active = selectedLanguages.includes(lang);
                    return (
                      <button
                        type="button"
                        key={lang}
                        onClick={() => handleLanguageToggle(lang)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                          active
                            ? "bg-amber-500/20 border-amber-500/50 text-amber-600 dark:text-amber-300"
                            : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-550 hover:border-slate-300"
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider">
                  Professional Bio
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your qualifications, publications or training tracks..."
                  className="w-full p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-808 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors resize-none"
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  LinkedIn / CV / Portfolio Link
                </label>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                  <input
                    type="url"
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                    placeholder="https://linkedin.com/in/... or drive link to CV"
                    className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Location details */}
          <div className="space-y-4">
            <h3 className="text-[10px] font-black uppercase tracking-widest text-indigo-655 dark:text-indigo-405 border-b border-indigo-500/10 pb-1">
              Address & Location
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Kolkata"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-905 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-455 uppercase tracking-wider block">
                  State
                </label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="e.g. West Bengal"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-905 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-805 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-450 uppercase tracking-wider block">
                  Postal Code
                </label>
                <input
                  type="text"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  placeholder="e.g. 700001"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-550 focus:ring-1 focus:ring-indigo-550 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/60 dark:border-slate-800/60">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-450 font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-indigo-650 hover:bg-indigo-550 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md shadow-indigo-500/10 cursor-pointer flex items-center gap-2"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
