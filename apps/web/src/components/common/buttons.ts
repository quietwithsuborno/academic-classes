import { cn } from "@/lib/utils";

// সব page-এর button এক জায়গায় (D-225, design audit #১–৩, বিকল্প ক):
// ভরা pink = মূল কাজ, pink border = পাশের কাজ (hover-এ হালকা pink), ধূসর = বন্ধ।
// মাপ দুটো: ৪৪px (তালিকা, card, dialog) আর `…Lg` ৪৮px (page-এর মূল কাজ)।
// কোণ ১০px (card-এর সাথে মিল)। ব্যতিক্রম শুধু হোম আর কোর্সের বড় "কিনুন" button (৫২px, hero / purchase-actions)।

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const base = cn(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 text-[15px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none",
  focusRing
);
const large = "min-h-12 px-5 text-base";

export const filledButton = cn(
  base,
  "bg-primary text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
);
export const outlineButton = cn(
  base,
  "border-[1.5px] border-primary bg-background text-primary hover:bg-accent disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground disabled:hover:bg-background"
);
export const disabledButton = cn(base, "bg-muted text-muted-foreground");

export const filledButtonLg = cn(filledButton, large);
export const outlineButtonLg = cn(outlineButton, large);
