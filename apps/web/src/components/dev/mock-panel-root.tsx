import { getTranslations } from "next-intl/server";
import { usesApi } from "@/lib/api/session";
import { getAuth } from "@/lib/auth";
import { getMockLiveSettings } from "@/lib/mock-data/live-class";
import { getMockPurchaseSettings } from "@/lib/mock-data/orders";
import { getMockPageSettings } from "@/lib/mock-data/pages";
import { DEVICE_CHANGE_LIMIT, getMockDeviceChangesLeft } from "@/lib/mock-data/devices";
import { getMockSettings, isMockPanelEnabled } from "@/lib/mock-data/mock-session";
import { getMockStaff } from "@/lib/mock-data/staff";
import { routes } from "@/config/site";
import { MockPanel } from "./mock-panel";

// Development-এর Mock panel (A-4, D-05): backend আসার আগে visitor/user/student আর A-05 code না ছুঁয়ে বদলানো।
// Root layout-এ; আসল site-এ (production, `MOCK_PANEL` ছাড়া) কিছুই render করে না। লেখা server-এ (D-32)।
export async function MockPanelRoot() {
  // API থাকলে কে login করা, কী কিনেছে সব সেখান থেকে; এখানকার বাছাই কিছু বদলাত না
  if (usesApi() || !isMockPanelEnabled()) return null;
  const [t, troles, auth, settings, changesLeft, live, purchase, pages, staff] = await Promise.all([
    getTranslations("MockPanel"),
    getTranslations("Staff.roles"),
    getAuth(),
    getMockSettings(),
    getMockDeviceChangesLeft(),
    getMockLiveSettings(),
    getMockPurchaseSettings(),
    getMockPageSettings(),
    getMockStaff(),
  ]);
  const statusName = { visitor: t("visitor"), user: t("user"), student: t("student") };

  return (
    <MockPanel
      status={auth.status}
      loginAs={settings.loginAs}
      deviceLimit={settings.deviceLimit}
      live={live}
      purchase={purchase}
      pages={pages}
      staffRole={staff?.role ?? null}
      staffHref={routes.questionBank}
      labels={{
        trigger: t("trigger"),
        triggerLabel: t("triggerLabel"),
        title: t("title"),
        note: t("note"),
        now: t("now", {
          state: auth.status === "visitor" ? statusName.visitor : `${statusName[auth.status]} · ${auth.user.name}`,
        }),
        ...statusName,
        userHint: t("userHint"),
        switchTitle: t("switchTitle"),
        switchHint: t("switchHint"),
        loginAsTitle: t("loginAsTitle"),
        deviceTitle: t("deviceTitle"),
        deviceHint: t("deviceHint"),
        on: t("on"),
        off: t("off"),
        changesLeft: t("changesLeft", { count: changesLeft }),
        resetChanges: t("resetChanges", { limit: DEVICE_CHANGE_LIMIT }),
        resetAll: t("resetAll"),
        liveTitle: t("liveTitle"),
        liveHint: t("liveHint"),
        liveStates: {
          auto: t("liveStates.auto"),
          before: t("liveStates.before"),
          late: t("liveStates.late"),
          postponed: t("liveStates.postponed"),
          live: t("liveStates.live"),
          ended: t("liveStates.ended"),
        },
        chatClosed: t("chatClosed"),
        videoFail: t("videoFail"),
        purchaseTitle: t("purchaseTitle"),
        purchaseHint: t("purchaseHint"),
        bkashResults: { paid: t("bkashResults.paid"), checking: t("bkashResults.checking"), failed: t("bkashResults.failed") },
        priceChanged: t("priceChanged"),
        bkashDown: t("bkashDown"),
        pagesTitle: t("pagesTitle"),
        pagesHint: t("pagesHint"),
        pageFlags: {
          ebooksEmpty: t("pageFlags.ebooksEmpty"),
          ebookError: t("pageFlags.ebookError"),
          refundDraft: t("pageFlags.refundDraft"),
          contactFail: t("pageFlags.contactFail"),
          notificationsError: t("pageFlags.notificationsError"),
          scriptGone: t("pageFlags.scriptGone"),
          scriptPageError: t("pageFlags.scriptPageError"),
          reviewFail: t("pageFlags.reviewFail"),
          commentFail: t("pageFlags.commentFail"),
          aiLimitLow: t("pageFlags.aiLimitLow"),
        },
        staffTitle: t("staffTitle"),
        staffHint: t("staffHint"),
        staffNone: t("staffNone"),
        staffOpen: t("staffOpen"),
        staffRoles: {
          superAdmin: troles("superAdmin"),
          subAdmin: troles("subAdmin"),
          teacher: troles("teacher"),
          editor: troles("editor"),
        },
        close: t("close"),
      }}
    />
  );
}
