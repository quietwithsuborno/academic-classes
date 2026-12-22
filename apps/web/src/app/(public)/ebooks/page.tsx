import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildEbookCards, getEbookLockedLabels } from "@/components/ebook/ebook-data";
import { EbookList } from "@/components/ebook/ebook-list";
import { FloatingActions } from "@/components/layout/floating-actions";
import { openQuestionConfig, routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import { getMockAuth } from "@/lib/mock-data/auth";
import { ebookSubjects, getMockEbooks } from "@/lib/mock-data/ebooks";
import { getMockGrades } from "@/lib/mock-data/grades";
import { getMockPageSettings } from "@/lib/mock-data/pages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Ebooks");
  return { title: `${t("pageTitle")} | ${siteConfig.name}` };
}

// "কোর্সের সাথে" ই-বুক কেনা কি না cookie দেখে (D-09)
export const instant = false;

// P-13 ই-বুক (spec 11 Dec; wireframe 01–12): শিরোনাম, দুইটা dropdown, card-এর grid, "আরো ই-বুক দেখুন"।
// ফ্রি = "পড়ুন" (reader); কোর্সের সাথে = "বিস্তারিত দেখুন" (কোন কোর্স কিনলে পাওয়া যায়, popup)।
export default async function EbooksPage() {
  const locale = await getCurrentLocale();
  const t = await getTranslations("Ebooks");
  const [auth, mockPages] = await Promise.all([getMockAuth(), getMockPageSettings()]);
  const ebooks = await buildEbookCards(mockPages.ebooksEmpty ? [] : getMockEbooks());
  const lockedLabels = await getEbookLockedLabels();
  const range = (length: number) => Array.from({ length }, (_, count) => count);

  return (
    <>
      <main className="mx-auto max-w-page px-4 pt-5 pb-10 lg:px-6 lg:pt-8 lg:pb-16">
        {/* URL-এর বাছাই পড়ে (useSearchParams), তাই Suspense (P-02-এর মতো) */}
        <Suspense>
          <EbookList
            ebooks={ebooks}
            grades={getMockGrades().map((grade) => ({ value: grade.slug, name: localize(grade.name, locale) }))}
            subjects={ebookSubjects.map((subject) => ({ value: subject.key, name: localize(subject.name, locale) }))}
            pageSize={openQuestionConfig.ebooksInitialCount}
            coursesHref={routes.courses}
            isVisitor={auth.status === "visitor"}
            labels={{
              title: t("pageTitle"),
              subtitle: t("subtitle"),
              gradeLabel: t("gradeLabel"),
              subjectLabel: t("subjectLabel"),
              allGrades: t("allGrades"),
              allSubjects: t("allSubjects"),
              listLabel: t("listLabel"),
              free: t("free"),
              read: t("read"),
              details: t("details"),
              loadMore: range(ebooks.length + 1).map((count) => t("loadMore", { count })),
              count: range(ebooks.length + 1).map((count) => t("count", { count })),
              emptyTitle: t("emptyTitle"),
              emptyText: t("emptyText"),
              emptyCta: t("emptyCta"),
              ...lockedLabels,
            }}
          />
        </Suspense>
      </main>
      <FloatingActions />
    </>
  );
}
