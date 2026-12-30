import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { SolutionView } from "@/components/exam-take/solution-view";
import { routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockLecturePracticeSeed } from "@/lib/mock-data/exams";
import { getMockLecturePracticeSet, getMockPracticeState, getMockSavedSelfPracticeSet, isMcqOnly } from "@/lib/mock-data/practice";
import { getMockPracticeSolution } from "@/lib/mock-data/solution";

type Props = { params: Promise<{ practiceId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamTake.solution");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login আর এই device-এর ফলের cookie দেখে
export const instant = false;

// D-08 প্র্যাকটিসের সমাধান (XM-B14, B16): জমার সাথে সাথে খোলে, শেষ জমার উত্তর ধরে।
export default async function PracticeSolutionPage({ params }: Props) {
  await requireDemoStudent();
  await connection();
  const { practiceId } = await params;
  const set = (await getMockSavedSelfPracticeSet(practiceId)) ?? (await getMockLecturePracticeSet(practiceId, getMockLecturePracticeSeed));
  if (!set || !isMcqOnly(set)) redirect(routes.practiceExams);
  const t = await getTranslations("ExamTake");
  return (
    <SolutionView
      solution={getMockPracticeSolution(set, await getMockPracticeState(set.key))}
      title={set.lecture ? t("practice.title") : t("practice.selfTitle")}
      back={{ href: routes.takePractice(set.key), label: t("solution.backToResult") }}
      locale={await getCurrentLocale()}
    />
  );
}
