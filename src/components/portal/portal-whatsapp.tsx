import { SocialIcon } from "@/components/layout/social-icon";
import { whatsappUrl } from "@/config/site";

// Portal-এর সব desktop screen-এ ভাসমান গোল WhatsApp (D-B24)। আগে নিচে ডান কোণে ছিল, রেজাল্টের তালিকায় "সমাধান দেখো"
// ঢেকে যেত; এখন sidebar-এর নিচের খালি জায়গায়, তাই কোনো page-এর কিছুই ঢাকে না (D-236)। নিচু screen-এ menu-র লেখা বাঁচাতে
// sidebar-এর ডান পাশে সরে: নতুন tab-এ support-এর WhatsApp।
// নম্বর site.ts থেকে (public site-এর মতো, পরে Admin setting)। Mobile/tablet-এ নেই — সেখানে tab bar (D-B08)।
// Public site-এর ঢেউ (D-56) এখানে নেই: পড়ার জায়গায় সারাক্ষণ নড়া জিনিস কম রাখা (D-39)।
export function PortalWhatsApp({ label }: { label: string }) {
  return (
    <a
      href={whatsappUrl()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className="fixed left-[calc(28px+env(safe-area-inset-left))] bottom-[calc(28px+env(safe-area-inset-bottom))] z-30 hidden size-[60px] items-center justify-center rounded-full bg-whatsapp text-white shadow-[0_6px_16px_rgb(0_0_0/0.30)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none lg:flex [@media(max-height:679px)]:left-[calc(154px+env(safe-area-inset-left))] print:hidden"
    >
      <SocialIcon name="whatsapp" tone="current" className="size-7" />
    </a>
  );
}
