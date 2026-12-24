import type { ReactNode } from "react";

/** Staff-এর menu-র একটা সারি (প্রশ্নব্যাংক আর admin): লেখা, icon আর সংখ্যা server-এ তৈরি */
export type StaffNavLink = {
  key: string;
  href: string;
  label: string;
  icon: ReactNode;
  /** শুধু ঠিক এই page-এ চালু; নইলে এর ভেতরের page-গুলোতেও */
  exact?: boolean;
  /** বাকির সংখ্যা (চালু ভাষায়); না থাকলে null */
  countText: string | null;
  /** পড়ার নাম, সংখ্যা-সহ ("অনুমোদন, ৩০টি বাকি") */
  ariaLabel?: string;
};
