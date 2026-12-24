import Link from "next/link";
import { FileClockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { FloatingActions } from "@/components/layout/floating-actions";
import { focusRing, textLink } from "@/components/purchase/purchase-parts";
import { filledButtonLg } from "@/components/common/buttons";
import { LoadFailed } from "@/components/common/load-failed";
import { routes } from "@/config/site";
import { formatNumber } from "@/lib/format";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import { getMockPageSettings } from "@/lib/mock-data/pages";
import { getPolicy } from "@/lib/public-site";
import { formatFullDate } from "@/lib/schedule-format";
import type { PolicyKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PolicyContents } from "./policy-contents";

export const policyHref: Record<PolicyKey, string> = {
  privacy: routes.privacyPolicy,
  refund: routes.refundPolicy,
  terms: routes.terms,
};

const policyOrder: PolicyKey[] = ["privacy", "refund", "terms"];

// P-14 গোপনীয়তা, P-15 রিফান্ড, P-16 শর্তাবলি — তিনটার একই layout (spec 11 Dec; wireframe 19–28):
// উপরে তিনটা tab, শিরোনাম + "শেষ হালনাগাদ", বাঁয়ে "এই page-এ আছে", ডানে "সংক্ষেপে" আর সেকশন,
// নিচে "কোনো প্রশ্ন আছে?"। লেখা প্রকাশ না হলে "এই নীতিটি শিগগিরই আসছে" (wireframe 25, 26)।
export async function PolicyPage({ policyKey }: { policyKey: PolicyKey }) {
  const locale = await getCurrentLocale();
  const t = await getTranslations("Policy");
  const mockPages = await getMockPageSettings();
  const loaded = await getPolicy(policyKey, { refundPublished: !mockPages.refundDraft });
  const title = t(`titles.${policyKey}`);
  const policy = loaded.state === "ok" ? loaded.data : null;
  const sections = (policy?.sections ?? []).map((section, index) => ({
    id: section.id,
    label: `${formatNumber(index + 1, locale)}. ${localize(section.title, locale)}`,
    points: section.points,
  }));

  const contactButton = (
    <Link href={routes.contact} className={cn(filledButtonLg, "shrink-0")}>
      {t("contact")}
    </Link>
  );

  return (
    <>
      <main className="mx-auto max-w-page px-4 pt-5 pb-12 lg:px-6 lg:pt-8 lg:pb-16">
        {/* তিনটা নীতির tab (link, আলাদা page): phone-এ জায়গা না ধরলে পাশে সরে */}
        <nav aria-label={t("tabsLabel")} className="-mx-4 mb-4 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:mb-5 lg:px-0 [&::-webkit-scrollbar]:hidden">
          <ul className="flex w-max gap-2">
            {policyOrder.map((key) => {
              const isActive = key === policyKey;
              return (
                <li key={key}>
                  <Link
                    href={policyHref[key]}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex h-11 items-center rounded-full border-[1.5px] px-4 text-[15px] whitespace-nowrap transition-colors lg:px-5",
                      isActive
                        ? "border-primary bg-primary font-semibold text-primary-foreground"
                        : "border-input bg-card hover:border-primary hover:text-primary",
                      focusRing
                    )}
                  >
                    {t(`titles.${key}`)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <h1 className="text-[22px] font-bold lg:text-[30px]">{title}</h1>

        {loaded.state === "failed" ? (
          <LoadFailed className="mt-5 lg:mt-6" />
        ) : !policy ? (
          <section className="mt-5 flex max-w-[640px] flex-col items-start gap-3 rounded-[10px] border bg-card p-5 lg:mt-6 lg:p-7">
            <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
              <FileClockIcon aria-hidden="true" className="size-6" />
            </span>
            <h2 className="text-lg font-bold lg:text-xl">{t("draftTitle")}</h2>
            <p className="text-muted-foreground">{t("draftText")}</p>
            {contactButton}
          </section>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("updated", { date: formatFullDate(policy.updatedAt, locale) })}
            </p>
            <div className="mt-5 grid gap-5 lg:mt-6 lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start lg:gap-12">
              <PolicyContents title={t("contents")} sections={sections.map(({ id, label }) => ({ id, label }))} />
              <div className="flex max-w-[760px] flex-col gap-7">
                <section aria-labelledby="policy-summary" className="rounded-[10px] bg-muted p-4 lg:p-5">
                  <h2 id="policy-summary" className="mb-2 text-lg font-bold lg:text-xl">
                    {t("summary")}
                  </h2>
                  <ul className="flex list-disc flex-col gap-2 pl-5 lg:text-[17px]">
                    {policy.summary.map((point, index) => (
                      <li key={index}>{localize(point, locale)}</li>
                    ))}
                  </ul>
                </section>

                {sections.map((section) => (
                  <section key={section.id} aria-labelledby={section.id}>
                    <h2 id={section.id} className="mb-2.5 scroll-mt-24 text-lg font-bold lg:text-[22px]">
                      {section.label}
                    </h2>
                    <ul className="flex list-disc flex-col gap-2 pl-5 lg:text-[17px]">
                      {section.points.map((point, index) => (
                        <li key={index}>
                          {localize(point, locale)}
                          {point.linkTo && (
                            <>
                              {" "}
                              <Link href={policyHref[point.linkTo]} className={textLink}>
                                {t(`titles.${point.linkTo}`)}
                              </Link>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

                <section
                  aria-labelledby="policy-question"
                  className="flex flex-col gap-3 rounded-[10px] border bg-card p-4 sm:flex-row sm:items-center sm:justify-between lg:p-5"
                >
                  <div>
                    <h2 id="policy-question" className="text-lg font-bold">
                      {t("questionTitle")}
                    </h2>
                    <p className="text-sm text-muted-foreground">{t("questionText")}</p>
                  </div>
                  {contactButton}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
      <FloatingActions />
    </>
  );
}
