import {
  BookOpenIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  ClipboardCheckIcon,
  HouseIcon,
  LayoutDashboardIcon,
  NotebookPenIcon,
  PencilLineIcon,
  TrendingUpIcon,
  TrophyIcon,
  type LucideIcon,
} from "lucide-react";
import type { PortalNavKey } from "@/lib/types";

// Portal-এর menu-র icon এক জায়গায় (sidebar, tab bar, "আরো" sheet, সারাংশ card — একই জিনিসের একই icon)।
// Server থেকে client-এ icon (function) পাঠানো যায় না, তাই key পাঠিয়ে এখানে থেকে নেওয়া (D-32-এর মতো)।
// Icon-এর চূড়ান্ত ধরন খোলা প্রশ্ন (UI-63); lucide-এর কাছাকাছি icon।
export const portalIcons: Record<PortalNavKey | "home", LucideIcon> = {
  home: HouseIcon,
  dashboard: LayoutDashboardIcon,
  courses: BookOpenIcon,
  routine: CalendarDaysIcon,
  exams: ClipboardCheckIcon,
  homework: PencilLineIcon,
  results: ChartColumnIcon,
  progress: TrendingUpIcon,
  mistakes: NotebookPenIcon,
  leaderboard: TrophyIcon,
};

export function PortalIcon({ name, className }: { name: PortalNavKey | "home"; className?: string }) {
  const Icon = portalIcons[name];
  return <Icon aria-hidden="true" className={className} />;
}
