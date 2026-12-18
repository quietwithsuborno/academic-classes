import { getTranslations } from "next-intl/server";
import { EmptyNote } from "@/components/common/empty-state";
import { requireStaff } from "@/lib/mock-data/staff";

// প্রশ্নব্যাংকের menu-র page (QB-2-এর জায়গা রাখা): শিরোনাম আর পাহারা; আসল page পরের ধাপে।
export async function generateMetadata() {
  const t = await getTranslations("QuestionBank");
  return { title: `${t("nav.aiImport")} | ${t("title")} | Academic Classes` };
}

export default async function QbAiImportPage() {
  await requireStaff("aiImport");
  const t = await getTranslations("QuestionBank");

  return (
    <>
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("nav.aiImport")}</h1>
      <EmptyNote className="mt-6">{t("comingSoon")}</EmptyNote>
    </>
  );
}
