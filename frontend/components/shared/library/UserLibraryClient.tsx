"use client";

import React from "react";
import StudentLibraryClient from "@/components/student/library/StudentLibraryClient";
import AspirantLibraryClient from "@/components/aspirant/library/AspirantLibraryClient";

export default function UserLibraryClient({ role = "Student" }: { role?: string }) {
  if (role.toLowerCase() === "aspirant") {
    return <AspirantLibraryClient />;
  }

  return <StudentLibraryClient />;
}
