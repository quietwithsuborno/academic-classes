import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { COPYRIGHT_YEAR, routes, type SocialKey } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getNumberLocale } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getDisplay, getSiteContact } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import { BackToTop } from "./back-to-top";
import { Logo } from "./logo";
import { SocialIcon } from "./social-icon";

// Footer (Spec 2.3 #11, FR-WEB-01; wireframe 01, 02)। সব page-এ, root layout থেকে (D-47)।
// Mobile: (১) logo + পরিচিতি পাশাপাশি; (২) যোগাযোগ | সোশ্যাল; (৩) নীতিমালা; (৪) ©।
// Tablet (৭৬৮–১০২৩, D-73): ৩ কলাম — logo ও পরিচিতি | যোগাযোগ | নীতিমালা, তার নিচে সোশ্যাল আর
//   "উপরে ফিরে যান"; নিচে শুধু ©।
// Desktop: ৪ কলাম — logo ও পরিচিতি | যোগাযোগ | নীতিমালা | সোশ্যাল মিডিয়া; নিচে ©।
// Tablet-এর জায়গা ঠিক করা হয় grid-এর column/row নম্বর দিয়ে; lg-তে `col-auto row-auto` দিয়ে
// আবার স্বাভাবিক ক্রমে ফেরে।
// পুরোটা server component: কোনো click state নেই।

const linkClass =
  "flex min-h-11 items-center underline-offset-4 transition-colors hover:text-primary hover:underline lg:min-h-0";

/** Footer সবসময় গাঢ় (`dark`), কিন্তু icon-এর ঘর হালকা রঙের, তাই `light-tints` (globals.css) */
const socialTints: Record<SocialKey, string> = {
  facebook: "light-tints bg-tint-blue",
  youtube: "light-tints bg-tint-pink",
  whatsapp: "light-tints bg-tint-mint",
};

export async function Footer() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Footer");
  // Admin যা দেননি তা থাকে না (G-25)
  const [contact, { everyPage }] = await Promise.all([getSiteContact(), getDisplay()]);
  const hasFloating = everyPage.showBottomBar || (everyPage.showWhatsappButton && Boolean(contact?.whatsapp));
  const { address, phone, email, tradeLicenseNumber, socialLinks = [] } = contact ?? {};

  // সালে হাজারের কমা চাই না (২,০২৬ না, ২০২৬), তাই formatNumber না
  const year = new Intl.NumberFormat(getNumberLocale(locale), { useGrouping: false }).format(
    COPYRIGHT_YEAR
  );

  const policies = [
    { href: routes.privacyPolicy, label: t("privacyPolicy") },
    { href: routes.refundPolicy, label: t("refundPolicy") },
    { href: routes.terms, label: t("terms") },
  ];

  return (
    <footer className="dark rounded-t-[36px] bg-footer text-foreground lg:rounded-t-[48px]">
      {/* Mobile-এ নিচে ১০৪px ফাঁকা: ভাসমান ৩ button আর WhatsApp যেন © না ঢাকে (B-05) */}
      <div
        className={cn(
          "mx-auto max-w-page px-4 pt-9 pb-[calc(28px+env(safe-area-inset-bottom))] lg:px-6 lg:pt-14",
          hasFloating && "max-lg:pb-[calc(104px+env(safe-area-inset-bottom))]"
        )}
      >
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 text-[15px] md:grid-cols-3 md:gap-x-8 lg:grid-cols-4 lg:gap-9">
          {/* ১. Logo ও পরিচিতি: mobile-এ পাশাপাশি, desktop-এ একটার নিচে আরেকটা */}
          <div className="col-span-2 flex items-start gap-3 md:col-span-1 md:row-span-2 md:flex-col lg:row-auto">
            <Logo className="shrink-0" />
            {everyPage.showFooterIntro && (
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground lg:text-[15px]">{t("about")}</p>
            )}
          </div>

          {/* ২. যোগাযোগ */}
          <div className="flex flex-col gap-2.5 md:col-start-2 md:row-span-2 md:row-start-1 lg:col-auto lg:row-auto">
            <h2 className="text-lg font-bold lg:text-xl">{t("contactTitle")}</h2>
            <address className="flex flex-col text-sm leading-relaxed text-muted-foreground not-italic lg:gap-1 lg:text-[15px]">
              {address && <span>{localize(address, locale)}</span>}
              {phone && (
                <a href={phone.href} aria-label={`${t("phoneLabel")}: ${phone.number}`} className={linkClass}>
                  {phone.number}
                </a>
              )}
              {email && (
                <a href={`mailto:${email}`} aria-label={`${t("emailLabel")}: ${email}`} className={`${linkClass} break-all`}>
                  {email}
                </a>
              )}
              {tradeLicenseNumber && <span>{t("tradeLicense", { number: tradeLicenseNumber })}</span>}
            </address>
          </div>

          {/* ৩. নীতিমালা: mobile-এ সবার শেষে (order-1), desktop-এ নিজের জায়গায় */}
          <nav aria-labelledby="footer-policies" className="order-1 flex flex-col gap-0 md:order-none md:col-start-3 md:row-start-1 lg:col-auto lg:row-auto lg:gap-2.5">
            <h2 id="footer-policies" className="mb-1 text-lg font-bold lg:mb-0 lg:text-xl">
              {t("policiesTitle")}
            </h2>
            {policies.map((policy) => (
              <Link key={policy.href} href={policy.href} className={linkClass}>
                {policy.label}
              </Link>
            ))}
          </nav>

          {/* ৪. সোশ্যাল মিডিয়া: শুধু icon, এক সারিতে (D-51); সব link নতুন tab-এ */}
          <nav aria-labelledby="footer-social" className="flex flex-col gap-1.5 md:col-start-3 md:row-start-2 lg:col-auto lg:row-auto lg:gap-2.5">
            {socialLinks.length > 0 && (
              <h2 id="footer-social" className="text-lg font-bold lg:text-xl">
                {t("socialTitle")}
              </h2>
            )}
            <ul className="flex flex-wrap gap-2.5 empty:hidden">
              {socialLinks.map((social) => (
                <li key={social.id}>
                  {/* লেখা নেই, তাই নাম aria-label-এ: "Facebook (নতুন ট্যাবে খুলবে)" */}
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${localize(social.label, locale)} ${t("opensNewTab")}`}
                    title={localize(social.label, locale)}
                    className={cn(
                      "flex size-11 items-center justify-center rounded-[16px] transition-transform duration-200 ease-out hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:scale-100",
                      socialTints[social.icon]
                    )}
                  >
                    <SocialIcon name={social.icon} className="size-6" />
                  </a>
                </li>
              ))}
            </ul>
            {/* Tablet-এ "উপরে ফিরে যান" এখানে, সোশ্যালের নিচে (D-73): ©-এর সারির ডানে রাখলে
                ভাসমান WhatsApp-এর নিচে ঢাকা পড়ত। Phone আর desktop-এ ©-এর সারিতে (নিচে)। */}
            <div className="mt-2 hidden md:block lg:hidden">
              <BackToTop label={t("backToTop")} />
            </div>
          </nav>
        </div>

        {/*
          © আর "উপরে ফিরে যান": desktop-এ এক সারিতে (© বাঁয়ে, button ডানে)।
          Mobile-এ button ©-এর উপরে, বাঁয়ে (flex-col-reverse): ডান কোণে পরে ভাসমান WhatsApp বসবে,
          সেখানে রাখলে button ঢাকা পড়ত।
        */}
        <div className="mt-6 flex flex-col-reverse items-start gap-3 border-t border-white/15 pt-3 lg:flex-row lg:items-center lg:justify-between lg:pt-4">
          <p className="text-sm text-muted-foreground">{t("copyright", { year })}</p>
          <div className="md:hidden lg:block">
            <BackToTop label={t("backToTop")} />
          </div>
        </div>
      </div>
    </footer>
  );
}
