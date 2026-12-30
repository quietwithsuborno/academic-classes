import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ScriptScreen } from "@/components/script/script-screen";
import { siteConfig } from "@/config/site";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockHomeworkScript } from "@/lib/mock-data/scripts";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Script");
  return { title: `${t("metaTitle")} | ${siteConfig.name}` };
}

// Login, জমা, Mock panel — সব cookie দেখে (D-142)
export const instant = false;

// D-16 হোমওয়ার্কের খাতা (D-05-এর "দাগানো খাতা দেখো" আর "জমা দেওয়া file"-এর "খাতাটা দেখো")। দেখা না হলে শুধু জমা দেওয়া পাতা (SC-B06)।
export default async function HomeworkScriptPage({ params }: Props) {
  await requireDemoStudent();
  // জমার সময় এখনকার সময় থেকে (D-96)
  await connection();
  const { id } = await params;
  const script = await getMockHomeworkScript(id);
  if (!script) notFound();
  return <ScriptScreen script={script} />;
}
