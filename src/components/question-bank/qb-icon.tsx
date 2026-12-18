import {
  ClipboardCheckIcon,
  FileTextIcon,
  FlagIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  ListTreeIcon,
  PencilLineIcon,
  ScanTextIcon,
  type LucideIcon,
} from "lucide-react";
import type { QbNavKey } from "./qb-nav";

// প্রশ্নব্যাংকের menu-র icon এক জায়গায় (sidebar, mobile menu)। Server থেকে key পাঠিয়ে এখানে থেকে নেওয়া (D-32-এর মতো)।
const qbIcons: Record<QbNavKey, LucideIcon> = {
  dashboard: LayoutDashboardIcon,
  aiImport: ScanTextIcon,
  questions: LibraryIcon,
  write: PencilLineIcon,
  approvals: ClipboardCheckIcon,
  reports: FlagIcon,
  papers: FileTextIcon,
  topics: ListTreeIcon,
};

export function QbIcon({ name, className }: { name: QbNavKey; className?: string }) {
  const Icon = qbIcons[name];
  return <Icon aria-hidden="true" className={className} />;
}
