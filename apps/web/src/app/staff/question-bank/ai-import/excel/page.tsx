import { Suspense } from "react";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { QbExcel, type QbExcelText } from "@/components/qb-ai/qb-excel";
import { qbAiSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { requireStaff, savesDirectly, getMockQbCatalogForStaff } from "@/lib/mock-data/staff";

export const instant = false; // কে login করা তা API থেকে জানা পর্যন্ত page অপেক্ষা করে (D-142)

// Q-06 Excel থেকে যোগ (spec §৮.৫, wireframe Q06-Upload / Sample / Check): AI ছাড়া, সীমা খরচ হয় না।
// কাজ সব `QbExcel`-এ (ফাইল পড়া আর যাচাই browser-এ, mock); এখানে লেখা আর অধিকার।
export async function generateMetadata() {
  const t = await getTranslations("QbExcel");
  const tq = await getTranslations("QuestionBank");
  return { title: `${t("title")} | ${tq("title")} | Academic Classes` };
}

export default function QbExcelPage() {
  return (
    <Suspense>
      <QbExcelContent />
    </Suspense>
  );
}

async function QbExcelContent() {
  const user = await requireStaff("addQuestion");
  await connection();
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("QbExcel");
  const ta = await getTranslations("QbAi");
  const tm = await getTranslations("QbDashboard.mine");
  const root = await getTranslations();
  const catalog = await getMockQbCatalogForStaff();
  const digits = Array.from({ length: 10 }, (_, digit) => formatNumber(digit, locale)).join("");
  const direct = savesDirectly(user);

  return (
    <QbExcel
      catalog={catalog}
      labels={root.raw("QbExcel") as QbExcelText}
      letters={[tm("opt.0"), tm("opt.1"), tm("opt.2"), tm("opt.3")]}
      digits={digits}
      direct={direct}
      hrefs={{ questions: direct ? routes.qbQuestions : `${routes.qbQuestions}?by=${user.id}&status=pending` }}
      settings={{ maxRows: qbAiSettings.excelMaxRows, perPage: qbAiSettings.excelRowsPerPage }}
      stepLabels={{ label: ta("stepsLabel"), done: ta("stepDone"), now: ta("stepNow") }}
      heading={<h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>}
    />
  );
}
