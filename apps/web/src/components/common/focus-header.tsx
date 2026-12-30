import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon, XIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

export const focusHeaderBackClass = cn(
  "flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors hover:text-primary",
  focusRing
);

/**
 * সব focus page-এর উপরের সরু বার (D-229; আগে D-08-এর ExamHeader, XM-B01): বাঁয়ে ফেরা/বের হওয়া,
 * মাঝে নাম আর ছোট লেখা, ডানে যা লাগে (সেভ, সময়, জমা, নম্বর, download, লাইভ)। ৬০px / md-তে ৬৪px, scroll করলেও থাকে।
 * পরীক্ষা, প্র্যাকটিস, সমাধান, খাতা, ই-বুক, লাইভ ক্লাস। Server আর client দুই জায়গা থেকেই ব্যবহার হয়।
 */
export function FocusHeader({
  title,
  subtitle,
  backHref,
  backLabel,
  icon = "back",
  backButton,
  titleAs = "p",
  children,
}: {
  title: string;
  subtitle: ReactNode;
  backHref: string;
  backLabel: string;
  icon?: "back" | "exit";
  /** Link-এর বদলে নিজের button (যেমন বের হওয়ার আগে নিশ্চিত করা, XM-B09) */
  backButton?: ReactNode;
  /** Page-এ আর কোনো h1 না থাকলে (খাতা, ই-বুক) নামটাই h1 */
  titleAs?: "h1" | "p";
  children?: ReactNode;
}) {
  const Icon = icon === "exit" ? XIcon : ChevronLeftIcon;
  const Title = titleAs;
  return (
    <header className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-1.5 bg-card shadow-[0_10px_24px_-18px_rgb(140_30_90/0.6)] pr-2.5 pl-1 md:h-16 md:gap-4 md:pr-6 md:pl-4">
      {backButton ?? (
        <Link href={backHref} aria-label={backLabel} className={focusHeaderBackClass}>
          <Icon aria-hidden="true" className="size-[22px]" />
        </Link>
      )}
      <div className="min-w-0 flex-1">
        <Title className="truncate text-[15px] leading-tight font-bold md:text-base">{title}</Title>
        <div className="truncate text-[13px] text-muted-foreground">{subtitle}</div>
      </div>
      {children}
    </header>
  );
}
