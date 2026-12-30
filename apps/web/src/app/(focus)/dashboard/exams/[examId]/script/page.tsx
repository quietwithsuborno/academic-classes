import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ScriptScreen } from "@/components/script/script-screen";
import { routes, siteConfig } from "@/config/site";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockSubmittedExamScript } from "@/lib/mock-data/scripts";

type Props = { params: Promise<{ examId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Script");
  return { title: `${t("submittedMetaTitle")} | ${siteConfig.name}` };
}

// Login আর পরীক্ষার অবস্থা cookie ও সময় দেখে (D-142)
export const instant = false;

// D-04-এর "জমা দেওয়া CQ খাতা দেখো" (D-205): রেজাল্টের আগে student-এর নিজের লেখা পাতা, দাগ-নম্বর ছাড়া। দাগানো খাতার
// screen-ই (D-16), "pending" অবস্থায়। প্রকাশ হয়ে গেলে এখানে 404 — তখন button দাগানো খাতায় নিয়ে যায়।
export default async function SubmittedExamScriptPage({ params }: Props) {
  await requireDemoStudent();
  // চলমান পরীক্ষা কিনা এখনকার সময় থেকে (D-96)
  await connection();
  const { examId } = await params;
  const script = await getMockSubmittedExamScript(examId);
  if (!script) notFound();
  return <ScriptScreen script={script} backHref={`${routes.exams}?tab=taken&course=${script.courseSlug}`} />;
}
