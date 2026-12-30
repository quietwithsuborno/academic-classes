import { cn } from "@/lib/utils";
import { focusRing } from "./buttons";

// শিক্ষার্থী, admin আর প্রশ্নব্যাংকের বাঁ পাশের গোলাপি menu (নতুন look, D-303, D-305)।
// রং `globals.css`-এর `--sidebar-*` থেকে। মাপ ঠিক রেখে panel sticky; নিচু screen-এ ভেতরে scroll।
export const sideNavFrame = "hidden w-[252px] shrink-0 pt-5 pr-1 pb-8 pl-5 lg:block print:hidden";

export const sideNavPanel =
  "sticky top-[93px] max-h-[calc(100dvh-109px)] overflow-y-auto rounded-[28px] bg-sidebar p-3 text-sidebar-foreground shadow-(--sidebar-shadow) [scrollbar-width:thin]";

/** `onPink` = গোলাপি panel-এ; না হলে সাদা জায়গায় (mobile-এর menu) */
export function sideNavLink(active: boolean, onPink: boolean) {
  return cn(
    "icon-play flex min-h-[46px] items-center gap-3 rounded-2xl px-3.5 text-base transition-[translate,background-color,color] duration-200 motion-safe:hover:translate-x-1",
    focusRing,
    onPink && "focus-visible:-outline-offset-2 focus-visible:outline-sidebar-foreground",
    active
      ? onPink
        ? "bg-sidebar-primary font-bold text-sidebar-primary-foreground shadow-[0_8px_14px_-8px_rgb(60_0_30/0.6)]"
        : "bg-primary font-bold text-primary-foreground"
      : onPink
        ? "font-medium hover:bg-sidebar-accent"
        : "font-medium hover:bg-accent hover:text-accent-foreground"
  );
}
