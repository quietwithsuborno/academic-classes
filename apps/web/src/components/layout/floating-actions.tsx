import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { quickActions } from "@/config/site";
import { usesApi } from "@/lib/api/session";
import { getAuth } from "@/lib/auth";
import { getDisplay, getWhatsappHref } from "@/lib/public-site";
import { FloatingDock, type FloatingDockAction } from "./floating-dock";

// ভাসমান WhatsApp + mobile-এর ভাসমান ৩ button (Spec 2.4, B-02, B-03, B-04, B-07)।
// Server-এ: login অবস্থা দেখে কোন ৩টা button (visitor/student), আর চালু ভাষায় লেখা।
// Client-এ (FloatingDock): কখন দেখাবে (IntersectionObserver) আর animation।
type Props = {
  /** Home: "stats" (সংখ্যার সারি পার হলে); না দিলে প্রথমবার scroll করলেই (P-02, D-71) */
  triggerId?: string | null;
};

// Suspense: কে login করা তা API থেকে আসে; scroll-এর আগে button এমনিতেই দেখা যায় না, তাই page অপেক্ষা করে না
export function FloatingActions(props: Props) {
  return (
    <Suspense fallback={null}>
      <FloatingActionsContent {...props} />
    </Suspense>
  );
}

async function FloatingActionsContent({ triggerId = null }: Props) {
  const t = await getTranslations("QuickActions");
  const [auth, whatsappHref, { everyPage }] = await Promise.all([getAuth(), getWhatsappHref(), getDisplay()]);

  const quick = everyPage.showBottomBar ? quickActions[auth.status].filter(({ key }) => key !== "examLeaderboard" || !usesApi()) : [];
  const actions: FloatingDockAction[] = quick.map((action) => ({
    key: action.key,
    href: action.href,
    emphasis: action.emphasis,
    opensLogin: action.opensLogin,
    afterLoginHref: action.afterLoginHref,
    label: t(action.key),
  }));

  return (
    <FloatingDock
      trigger={triggerId === null ? { type: "scroll" } : { type: "region", id: triggerId }}
      actions={actions}
      size={auth.status === "student" ? "lg" : "md"}
      navLabel={t("navLabel")}
      whatsapp={whatsappHref && everyPage.showWhatsappButton ? { href: whatsappHref, label: t("whatsapp") } : null}
    />
  );
}
