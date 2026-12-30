import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { PracticeView } from "@/components/exam-take/practice-view";
import { routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockPracticeState, getMockSelfPracticeSet } from "@/lib/mock-data/practice";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamTake.practice");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login আর URL-এর বাছাই দেখে
export const instant = false;

// D-08 নিজে প্র্যাকটিস (XM-B15), D-04-এর "প্র্যাকটিস শুরু করো" থেকে। শুধু MCQ হলে প্রশ্ন (প্রতিবার নতুন বার),
// জমার পরে `practice/<key>`-এ ফল। সৃজনশীল বা মেশানো হলে প্রশ্ন আর নমুনা উত্তর। ভুল বাছাই হলে প্র্যাকটিসের তালিকায়।
export default async function NewPracticePage({ searchParams }: Props) {
  await requireDemoStudent();
  await connection();
  const raw = await searchParams;
  const query = new URLSearchParams(
    Object.entries(raw).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : []))
  ).toString();
  const set = await getMockSelfPracticeSet(query);
  if (!set) redirect(routes.practiceExams);
  return <PracticeView set={set} state={await getMockPracticeState(set.key)} locale={await getCurrentLocale()} startFresh />;
}
