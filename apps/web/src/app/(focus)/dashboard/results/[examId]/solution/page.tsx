import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { SolutionView } from "@/components/exam-take/solution-view";
import { routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockMarksheet } from "@/lib/mock-data/results";
import { getMockExamSolution } from "@/lib/mock-data/solution";

type Props = { params: Promise<{ examId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamTake.solution");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login আর কোর্সের অবস্থা cookie থেকে (D-142)
export const instant = false;

// D-08 লাইভ পরীক্ষার সমাধান (XM-B16, RS-B07), D-06-এর রেজাল্ট আর মার্কশিট থেকে। Window শেষের পরের পরীক্ষাগুলোই
// রেজাল্টে আসে, তাই এখানে আলাদা সময় দেখা নেই; দাওনি এমন পরীক্ষারও খোলে (UI-67)। ফেরা: মার্কশিট থাকলে সেখানে।
export default async function ExamSolutionPage({ params }: Props) {
  await requireDemoStudent();
  // মার্কশিটের তারিখ আজ থেকে গোনা (D-96)
  await connection();
  const { examId } = await params;
  const solution = await getMockExamSolution(examId);
  if (!solution) notFound();
  const t = await getTranslations("ExamTake.solution");
  const locale = await getCurrentLocale();
  const sheet = await getMockMarksheet(examId);
  return (
    <SolutionView
      solution={solution}
      title={solution.title ? localize(solution.title, locale) : t("title")}
      back={sheet ? { href: routes.marksheet(examId), label: t("backToMarksheet") } : { href: routes.results, label: t("backToResults") }}
      locale={locale}
    />
  );
}
