import { cn } from "@/lib/utils";

// সব page-এর button এক জায়গায় (D-225, design audit #১–৩, বিকল্প ক):
// ভরা pink = মূল কাজ, pink border = পাশের কাজ (hover-এ হালকা pink), ধূসর = বন্ধ।
// মাপ দুটো: ৪৪px (তালিকা, card, dialog) আর `…Lg` ৪৮px (page-এর মূল কাজ)।
// পুরো গোল কোণ আর ফোলা ছায়া (নতুন look, D-303)। ব্যতিক্রম শুধু হোম আর কোর্সের বড় "কিনুন" button (৫২px, hero / purchase-actions)।

export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const base = cn(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap transition-[translate,background-color,color] duration-200 enabled:hover:-translate-y-0.5 [a&]:hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0!",
  focusRing
);
const large = "min-h-12 px-5 text-base";

export const filledButton = cn(
  base,
  "clay-fill bg-primary text-primary-foreground hover:bg-primary/90 disabled:shadow-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
);
export const outlineButton = cn(
  base,
  "clay-soft border-2 border-primary bg-card text-primary hover:bg-accent disabled:shadow-none disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground disabled:hover:bg-card"
);
export const disabledButton = cn(base, "bg-muted text-muted-foreground");

// Filter আর বাছাইয়ের chip: বাছা = ভরা pink, বাকি = ফোলা, রং `--field` থেকে (page-এ সাদা, card-এর ভেতরে হালকা গোলাপি)। মাপ আর `rounded-full` যেখানে বসে সেখানে।
export const chipOn = "clay-fill border-transparent bg-primary font-semibold text-primary-foreground";
export const chipOff = "clay-soft border-transparent bg-field text-foreground hover:text-primary";

export const filledButtonLg = cn(filledButton, large);
export const outlineButtonLg = cn(outlineButton, large);
