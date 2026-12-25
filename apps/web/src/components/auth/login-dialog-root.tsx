import type { ReactNode } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getSession, usesApi } from "@/lib/api/session";
import { formatNumber } from "@/lib/format";
import { getWhatsappHref } from "@/lib/public-site";
import { LoginDialogProvider } from "./login-dialog";
import type { LoginMessageKind } from "./login-message";

/** Login নিজে থেকে শেষ হয়ে গেলে কোন বার্তা (F-6)। নিজে logout করলে বা নতুন করে login করলে কিছু না। */
const endMessages: Record<string, LoginMessageKind | undefined> = {
  deviceRemoved: "deviceRemoved",
  suspended: "suspended",
  roleChanged: "accountChanged",
  identityChanged: "accountChanged",
};

// Root layout-এ: popup-এর লেখা server-এ চালু ভাষায় বানিয়ে client provider-এ পাঠানো (D-21, D-32)।
// ভাষা বদলালে (`router.refresh()`, D-20) এখান থেকে নতুন লেখা আসে (A-B10)।
export async function LoginDialogRoot({ children }: { children: ReactNode }) {
  const t = await getTranslations("Login");
  const td = await getTranslations("DeviceLimit");
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const [session, whatsappHref] = await Promise.all([getSession(), getWhatsappHref()]);
  const endReason = session?.endReason;
  const message = (kind: LoginMessageKind) => ({ title: t(`messages.${kind}.title`), text: t(`messages.${kind}.text`) });

  return (
    <LoginDialogProvider
      usesApi={usesApi()}
      whatsappHref={whatsappHref}
      isLoggedIn={Boolean(session?.user)}
      endMessage={(endReason && endMessages[endReason]) || null}
      labels={{
        title: t("title"),
        google: t("google"),
        close: t("close"),
        deviceLimit: {
          description: td("description"),
          deviceList: td("deviceList"),
          logout: td("logout"),
          whatsapp: td("whatsapp"),
          close: td("close"),
        },
        messages: {
          failed: message("failed"),
          suspended: message("suspended"),
          deviceRemoved: message("deviceRemoved"),
          accountChanged: message("accountChanged"),
          android: message("android"),
          iphone: message("iphone"),
          tryAgain: t("messages.tryAgain"),
          loginAgain: t("messages.loginAgain"),
          whatsapp: t("messages.whatsapp"),
          failedHelp: t("messages.failedHelp"),
          removedHelp: t("messages.removedHelp"),
          tellUs: t("messages.tellUs"),
          openChrome: t("messages.openChrome"),
          copyLink: t("messages.copyLink"),
          copied: t("messages.copied"),
          copyFailed: t("messages.copyFailed"),
          safariSteps: [
            { number: formatNumber(1, locale), text: t("messages.safariStep1") },
            { number: formatNumber(2, locale), text: t("messages.safariStep2") },
          ],
        },
        terms: t.rich("terms", {
          terms: (chunks) => <Link href={routes.terms}>{chunks}</Link>,
          privacy: (chunks) => <Link href={routes.privacyPolicy}>{chunks}</Link>,
        }),
      }}
    >
      {children}
    </LoginDialogProvider>
  );
}
