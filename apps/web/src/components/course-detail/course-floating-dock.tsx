"use client";

import { FloatingDock, type FloatingDockAction } from "@/components/layout/floating-dock";
import { routes } from "@/config/site";
import { useCoursePurchase } from "./course-purchase-state";

// P-03-এর mobile ভাসমান ৩ button + WhatsApp (C-B04, spec 3.4)। কোন button, সেটা server-এ ঠিক হয়
// (page.tsx); এখানে শুধু card-এ "কার্টে যোগ" চাপলে তালিকা বদলানো (২য় button → "কার্ট দেখো"),
// আর কখন দেখা দেবে সেটা card-এর `PurchaseCardWatch` থেকে।
export function CourseFloatingDock({
  actions,
  inCartActions,
  navLabel,
  whatsapp,
}: {
  actions: FloatingDockAction[];
  /** Cart-এ থাকলে যে তালিকা (শুধু পেইড course-এ; নাহলে null) */
  inCartActions: FloatingDockAction[] | null;
  navLabel: string;
  whatsapp: { href: string; label: string } | null;
}) {
  const { inCart, cardPassed, buyNow, enrollFree } = useCoursePurchase();
  // "এখনই কিনুন" আর "ফ্রি এনরোল": card-এর মতোই (visitor-এ আগে login) — চাপার কাজ এখানে বসে
  const withBuyNow = (list: FloatingDockAction[]) =>
    list.map((action) =>
      action.key === "buyNow"
        ? { ...action, href: null, onClick: () => buyNow(routes.checkout) }
        : action.key === "freeEnroll"
          ? { ...action, href: null, onClick: enrollFree } // card-এর মতোই (D-121)
          : action
    );
  return (
    <FloatingDock
      trigger={{ type: "controlled", visible: cardPassed }}
      actions={withBuyNow(inCart && inCartActions ? inCartActions : actions)}
      size="lg"
      navLabel={navLabel}
      whatsapp={whatsapp}
    />
  );
}
