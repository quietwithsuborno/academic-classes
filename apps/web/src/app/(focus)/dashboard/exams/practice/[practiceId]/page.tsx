import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { PracticeView } from "@/components/exam-take/practice-view";
import { routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockLecturePracticeSeed, getMockSelfPractices } from "@/lib/mock-data/exams";
import { getMockLecturePracticeSet, getMockPracticeState, getMockSavedSelfPracticeSet } from "@/lib/mock-data/practice";

type Props = { params: Promise<{ practiceId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ExamTake.practice");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login আর এই device-এর ফলের cookie দেখে
export const instant = false;

// D-08 প্র্যাকটিস (XM-B14): লেকচারের (id = লেকচারের id), বা নিজে বাছা প্র্যাকটিস জমার পরে তার key।
// জমা থাকলে ফল, নইলে প্রশ্ন। D-04-এর "দেওয়া প্র্যাকটিস"-এর নমুনা সারি (sp_…) আবার একই বাছাইয়ে খোলে।
export default async function PracticePage({ params }: Props) {
  await requireDemoStudent();
  await connection();
  const { practiceId } = await params;

  const seed = (await getMockSelfPractices()).find((item) => item.id === practiceId && item.id.startsWith("sp_"));
  if (seed) {
    const query = new URLSearchParams({
      course: seed.courseSlug,
      subject: seed.subjectId,
      chapters: seed.chapterNumbers.map((number) => `${seed.subjectId}-${number}`).join(","),
      topics: "",
      levels: seed.difficulties.join(","),
      questions: seed.questions === "board" ? "board:creative,short,mcq" : seed.questions.map(({ kind, count }) => `${kind}:${count}`).join(","),
    });
    redirect(routes.newPractice(query.toString()));
  }

  const set = (await getMockSavedSelfPracticeSet(practiceId)) ?? (await getMockLecturePracticeSet(practiceId, getMockLecturePracticeSeed));
  if (!set) redirect(routes.practiceExams);
  return <PracticeView set={set} state={await getMockPracticeState(set.key)} locale={await getCurrentLocale()} />;
}
