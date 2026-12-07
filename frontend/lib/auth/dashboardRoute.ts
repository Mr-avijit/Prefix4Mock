/**
 * Centralized dashboard route mapping.
 * Returns the exact route path for each user role code.
 *
 * @param roleCode The code of the user's role (e.g. 'student', 'aspirant', 'expert', 'admin')
 * @returns The destination dashboard path, or null if the role is unrecognized or empty.
 */
export function getDashboardRoute(roleCode: string | null | undefined): string | null {
  if (!roleCode) return null;
  
  const normalized = roleCode.toLowerCase().trim();
  
  switch (normalized) {
    case "admin":
      return "/admin/dashboard";
    case "expert":
      return "/expert/dashboard";
    case "partner":
      return "/partner";
    case "aspirant":
      return "/aspirant/dashboard";
    case "student":
      return "/student/dashboard";
    default:
      return null;
  }
}
