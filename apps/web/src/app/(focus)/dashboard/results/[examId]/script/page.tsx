import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ScriptScreen } from "@/components/script/script-screen";
import { siteConfig } from "@/config/site";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockExamScript } from "@/lib/mock-data/scripts";

type Props = { params: Promise<{ examId: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Script");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login, প্রকাশ, Mock panel — সব cookie দেখে (D-142)
export const instant = false;

// D-16 পরীক্ষার দাগানো খাতা (মার্কশিটের "দাগানো খাতা দেখো")। শুধু যার খাতা, আর রেজাল্ট প্রকাশের পরে; নাহলে 404 (SC-B06)।
export default async function ExamScriptPage({ params }: Props) {
  await requireDemoStudent();
  // মার্কশিটের তারিখ এখনকার সময় থেকে (D-96)
  await connection();
  const { examId } = await params;
  const script = await getMockExamScript(examId);
  if (!script) notFound();
  return <ScriptScreen script={script} />;
}
