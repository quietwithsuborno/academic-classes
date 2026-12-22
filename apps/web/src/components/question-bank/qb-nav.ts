import type { QbPermission } from "@/lib/types";
import { routes } from "@/config/site";

// প্রশ্নব্যাংকের menu (wireframe Q-01, spec 2.2): ক্রম canvas-এর মতো। `permission` না থাকলে menu-তে দেখায় না
// (ধূসর না, লুকানো; spec 2.1)। ড্যাশবোর্ড আর সব প্রশ্ন সবার।
export type QbNavKey = "dashboard" | "aiImport" | "questions" | "write" | "approvals" | "reports" | "papers" | "topics";

export const qbNav: { key: QbNavKey; href: string; permission?: QbPermission }[] = [
  { key: "dashboard", href: routes.questionBank },
  { key: "aiImport", href: routes.qbAiImport, permission: "aiImport" },
  { key: "questions", href: routes.qbQuestions },
  { key: "write", href: routes.qbWrite, permission: "addQuestion" },
  { key: "approvals", href: routes.qbApprovals, permission: "approve" },
  { key: "reports", href: routes.qbReports, permission: "reports" },
  { key: "papers", href: routes.qbPapers, permission: "papers" },
  { key: "topics", href: routes.qbTopics, permission: "topics" },
];

/** Sidebar-এ যা যায়: লেখা আর সংখ্যা server-এ তৈরি */
export type QbNavLink = {
  key: QbNavKey;
  href: string;
  label: string;
  /** বাকির সংখ্যা (চালু ভাষায়); না থাকলে null */
  countText: string | null;
  /** পড়ার নাম, সংখ্যা-সহ ("অনুমোদন, ৩০টি বাকি") */
  ariaLabel?: string;
};
