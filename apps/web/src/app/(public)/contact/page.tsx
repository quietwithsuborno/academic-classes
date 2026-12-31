import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRightIcon, MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { ContactForm } from "@/components/contact/contact-form";
import { FloatingActions } from "@/components/layout/floating-actions";
import { SocialIcon } from "@/components/layout/social-icon";
import { focusRing, textLink } from "@/components/purchase/purchase-parts";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { usesApi } from "@/lib/api/session";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatDigits, formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockProfile } from "@/lib/mock-data/profile";
import { getDisplay, getFaqs, getSiteContact } from "@/lib/public-site";
import { cn } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Contact");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// লগইন করা থাকলে প্রোফাইল থেকে নাম আর নম্বর (cookie, D-09)
export const instant = false;

const card = "clay border bg-card p-4 sm:p-5 lg:p-6";

type Channel = {
  key: string;
  href: string;
  external: boolean;
  icon: ReactNode;
  title: string;
  value: string;
  note: string | null;
  emphasis: boolean;
};

// P-17 যোগাযোগ (spec 11 Dec; wireframe 29–38): তিনটা মাধ্যম, বার্তার form, ডানে ঠিকানা/ম্যাপ, সোশ্যাল, "আগে দেখে নিন"।
export default async function ContactPage() {
  const locale = await getCurrentLocale();
  const t = await getTranslations("Contact");
  const profile = (await getMockProfile())?.profile;
  const [contact, { contact: shown }, faqs] = await Promise.all([getSiteContact(), getDisplay(), getFaqs()]);
  // বার্তা নেওয়ার API এখনো নেই; form দেখালে বার্তা হারাত (D-302)
  const showForm = shown.showForm && !usesApi();
  // Admin যা দেননি তার card বা অংশ থাকে না (G-25)
  const { whatsapp, phone, email, address, officeHours } = contact ?? {};
  const socialLinks = contact?.socialLinks.filter(({ icon }) => icon !== "whatsapp") ?? [];
  const hours = formatNumber(openQuestionConfig.contactReplyHours, locale);
  const newTab = <span className="sr-only"> {t("newTab")}</span>;

  const channels = [
    whatsapp && {
      key: "whatsapp",
      href: whatsapp.href,
      external: true,
      icon: <SocialIcon name="whatsapp" tone="current" className="size-5" />,
      title: t("whatsapp"),
      value: formatDigits(whatsapp.number, locale),
      note: t("whatsappNote"),
      emphasis: true,
    },
    phone && {
      key: "phone",
      href: phone.href,
      external: false,
      icon: <PhoneIcon aria-hidden="true" className="size-5" />,
      title: t("phone"),
      value: formatDigits(phone.number, locale),
      note: officeHours ? localize(officeHours, locale) : null,
      emphasis: false,
    },
    email && {
      key: "email",
      href: `mailto:${email}`,
      external: false,
      icon: <MailIcon aria-hidden="true" className="size-5" />,
      title: t("email"),
      value: email,
      note: t("emailNote", { hours }),
      emphasis: false,
    },
  ].filter((channel) => Boolean(channel)) as Channel[];

  return (
    <>
      <main className="mx-auto max-w-page px-4 pt-5 pb-12 lg:px-6 lg:pt-8 lg:pb-16">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("pageTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground lg:text-[15px]">{t("subtitle")}</p>

        {!contact && <LoadFailed className="mt-5" />}
        {/* ---------- তিনটা মাধ্যম ---------- */}
        <ul aria-label={t("channelsLabel")} className="mt-5 grid gap-3 empty:hidden md:grid-cols-3 lg:mt-6 lg:gap-5">
          {channels.map((channel) => (
            <li key={channel.key}>
              <a
                href={channel.href}
                {...(channel.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className={cn(
                  "flex h-full items-center gap-3.5 rounded-lg border p-4 transition-colors lg:gap-4 lg:p-5",
                  channel.emphasis
                    ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-card hover:border-primary",
                  focusRing
                )}
              >
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-full lg:size-12",
                    channel.emphasis ? "bg-primary-foreground text-primary" : "bg-muted text-foreground"
                  )}
                >
                  {channel.icon}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{channel.title}</span>
                  <span className="break-all">{channel.value}</span>
                  {channel.note && (
                    <span className={cn("text-sm", channel.emphasis ? "text-primary-foreground/85" : "text-muted-foreground")}>
                      {channel.note}
                    </span>
                  )}
                </span>
                {channel.external && newTab}
              </a>
            </li>
          ))}
        </ul>

        <div
          className={cn(
            "mt-5 grid gap-5 lg:mt-6 lg:items-start lg:gap-7",
            showForm && "lg:grid-cols-[minmax(0,1fr)_420px]"
          )}
        >
          {showForm && (
            <ContactForm
              initialName={profile?.fullName ?? ""}
              initialMobile={profile?.mobile ?? ""}
              labels={{
                title: t("formTitle"),
                prefilled: t("prefilled"),
                name: t("name"),
                namePlaceholder: t("namePlaceholder"),
                mobile: t("mobile"),
                mobilePlaceholder: t("mobilePlaceholder"),
                topic: t("topic"),
                topics: {
                  course: t("topics.course"),
                  payment: t("topics.payment"),
                  login: t("topics.login"),
                  refund: t("topics.refund"),
                  other: t("topics.other"),
                },
                message: t("message"),
                messagePlaceholder: t("messagePlaceholder"),
                errors: {
                  name: t("errors.name"),
                  mobile: t("errors.mobile"),
                  topic: t("errors.topic"),
                  message: t("errors.message"),
                },
                send: t("send"),
                sending: t("sending"),
                resend: t("resend"),
                privacy: t.rich("privacy", {
                  link: (chunks) => (
                    <Link href={routes.privacyPolicy} className={cn(textLink, "font-normal")}>
                      {chunks}
                    </Link>
                  ),
                }),
                failed: whatsapp
                  ? t.rich("failed", {
                      link: (chunks) => (
                        <a href={whatsapp.href} target="_blank" rel="noopener noreferrer" className={textLink}>
                          {chunks}
                          {newTab}
                        </a>
                      ),
                    })
                  : t("failedPlain"),
                sentTitle: t("sentTitle"),
                another: t("another"),
              }}
            />
          )}

          {/* Form না থাকলে এই card-গুলোই পাশাপাশি */}
          <div className={showForm ? "flex flex-col gap-5" : "grid items-start gap-5 md:grid-cols-2"}>
            {/* ---------- ঠিকানা আর ম্যাপ ---------- */}
            {address && (
              <section aria-labelledby="contact-address" className={card}>
                <h2 id="contact-address" className="mb-3 text-lg font-bold lg:text-xl">
                  {t("addressTitle")}
                </h2>
                <p className="flex items-start gap-2">
                  <MapPinIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                  {localize(address, locale)}
                </p>
                {!shown.showMap ? null : openQuestionConfig.mapEmbedUrl ? (
                  <iframe
                    src={openQuestionConfig.mapEmbedUrl}
                    title={t("mapTitle")}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    className="mt-3 aspect-[16/10] w-full rounded-lg border"
                  />
                ) : (
                  // ঠিকানা আর ম্যাপ client দিলে embed বসবে (openQuestionConfig.mapEmbedUrl)
                  <div
                    aria-hidden="true"
                    className="mt-3 flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-dashed bg-muted text-muted-foreground"
                  >
                    <MapPinIcon className="size-8" />
                  </div>
                )}
                {shown.showMap && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(localize(address, locale))}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(textLink, "mt-2 inline-flex min-h-11 items-center gap-1 text-sm")}
                  >
                    {t("mapLink")}
                    <ArrowUpRightIcon aria-hidden="true" className="size-4" />
                    {newTab}
                  </a>
                )}
              </section>
            )}

            {/* ---------- সোশ্যাল মিডিয়া ---------- */}
            {socialLinks.length > 0 && (
              <section aria-labelledby="contact-social" className={card}>
                <h2 id="contact-social" className="mb-3 text-lg font-bold lg:text-xl">
                  {t("socialTitle")}
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {socialLinks.map((link) => (
                      <li key={link.id}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            "flex h-11 items-center gap-2 rounded-full border bg-card px-3.5 transition-colors hover:border-primary hover:text-primary",
                            focusRing
                          )}
                        >
                          <SocialIcon name={link.icon} className="size-5" />
                          {localize(link.label, locale)}
                          <ArrowUpRightIcon aria-hidden="true" className="size-4" />
                          {newTab}
                        </a>
                      </li>
                    ))}
                </ul>
              </section>
            )}

            {/* ---------- আগে দেখে নিন ---------- */}
            <section aria-labelledby="contact-see-first" className={card}>
              <h2 id="contact-see-first" className="mb-1 text-lg font-bold lg:text-xl">
                {t("seeFirstTitle")}
              </h2>
              <ul className="flex flex-col">
                {faqs.length > 0 && (
                  <li>
                    <Link href={routes.faq} className={cn(textLink, "inline-flex min-h-11 items-center")}>
                      {t("faq")}
                    </Link>
                  </li>
                )}
                <li>
                  <Link href={routes.refundPolicy} className={cn(textLink, "inline-flex min-h-11 items-center")}>
                    {t("refund")}
                  </Link>
                </li>
              </ul>
            </section>
          </div>
        </div>
      </main>
      <FloatingActions />
    </>
  );
}
