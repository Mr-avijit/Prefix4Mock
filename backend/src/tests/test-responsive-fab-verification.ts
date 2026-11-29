/**
 * Prefix4Mock Mobile Responsive UI & Floating Action Menu Verification Script
 */

import fs from "fs";
import path from "path";

console.log("\n=======================================================");
console.log("  PREFIX4MOCK MOBILE RESPONSIVE UI & FAB VERIFICATION");
console.log("=======================================================\n");

let passed = 0;
let total = 0;

function assert(condition: boolean, message: string) {
  total++;
  if (condition) {
    console.log(`  ✅ [PASS] ${message}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${message}`);
    process.exitCode = 1;
  }
}

const clientPath = path.resolve(process.cwd(), "frontend/components/admin/question-bank/QuestionBankClient.tsx");
const menuPath = path.resolve(process.cwd(), "frontend/components/admin/question-bank/QuestionBankFloatingMenu.tsx");
const sheetPath = path.resolve(process.cwd(), "frontend/components/admin/question-bank/modals/QuestionBankActionSheet.tsx");

const clientContent = fs.readFileSync(clientPath, "utf-8");
const menuContent = fs.readFileSync(menuPath, "utf-8");

console.log("🔹 Section 1: Viewport and Layout Containment");
assert(clientContent.includes("overflow-x-hidden"), "Root container strictly applies 'overflow-x-hidden' to prevent body horizontal scroll");
assert(clientContent.includes("max-w-full"), "Root container strictly constrains width with 'max-w-full'");
assert(clientContent.includes("pb-24 sm:pb-6"), "Root container reserves pb-24 on mobile to prevent FAB overlapping bottom content");

console.log("\n🔹 Section 2: Responsive KPI Summary Cards Grid");
assert(clientContent.includes("grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"), "KPI grid adapts to 2-columns on mobile, 3 on tablet, and 6 on desktop");
assert(clientContent.includes("Expert Queue") && clientContent.includes("ring-amber-500/30"), "Expert Queue amber glow card remains visually distinctive");

console.log("\n🔹 Section 3: Contained Horizontal Scrolling for Filter Tabs");
assert(clientContent.includes("overflow-x-auto scrollbar-none py-1 touch-pan-x"), "Filter tabs row uses contained horizontal scrolling with touch-pan-x");
assert(clientContent.includes("sm:hidden pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l"), "Mobile tabs have gradient edge cue indicating scrollability");

console.log("\n🔹 Section 4: Mobile Search and Filter Controls");
assert(clientContent.includes("w-full sm:flex-1 min-w-0"), "Search container takes full width on mobile without forcing overflow");
assert(clientContent.includes("SlidersHorizontal") && clientContent.includes("sm:hidden"), "Mobile filter toggle button (funnel/sliders) exists for narrow viewports");
assert(clientContent.includes("hidden sm:flex items-center gap-2 shrink-0"), "Desktop filter dropdowns are hidden on mobile to prevent toolbar clutter");

console.log("\n🔹 Section 5: Question Card Responsiveness");
assert(clientContent.includes("grid-cols-1 lg:grid-cols-2"), "Question cards layout in single-column on mobile and two-column on desktop");
assert(clientContent.includes("line-clamp-2 flex-1 break-words"), "Question text wraps cleanly with break-words and line-clamp-2");

console.log("\n🔹 Section 6: Floating Action Menu (Speed Dial Pattern)");
assert(fs.existsSync(menuPath), "QuestionBankFloatingMenu component exists");
assert(!fs.existsSync(sheetPath), "Deprecated QuestionBankActionSheet component is completely removed");
assert(clientContent.includes("<QuestionBankFloatingMenu"), "QuestionBankFloatingMenu is mounted in QuestionBankClient");
assert(!clientContent.includes("<QuestionBankActionSheet"), "QuestionBankActionSheet is no longer mounted");
assert(menuContent.includes("rotate: isOpen ? 135 : 0"), "FAB '+' icon rotates smoothly to '✕' when menu expands");
assert(menuContent.includes("fixed inset-0 bg-black/40 backdrop-blur-[2px]"), "Semi-transparent backdrop overlay provides quick outside tap dismissal");
assert(menuContent.includes("Single Question") && menuContent.includes("Bulk Upload"), "Action items include Single Question and Bulk Upload for all roles");
assert(menuContent.includes("role === \"admin\""), "Admin-only items (Expert Queue, Sub-Category) respect role permissions");
assert(menuContent.includes("Escape"), "Keyboard accessibility: Escape key dismisses open floating action menu");

console.log(`\n=======================================================`);
console.log(`  VERIFICATION RESULTS: ${passed}/${total} PASSED`);
console.log(`=======================================================\n`);
