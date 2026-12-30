import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale } from "next-intl/server";
import { routes } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { requireStudent } from "@/lib/auth";
import { currentTime } from "@/lib/schedule-format";
import { getCourseStudy } from "@/lib/study";

/** D-09, D-10 আর D-11-এর শুরু: student না হলে বা কোর্সটা নিজের না হলে (→ P-03) এখানেই থামে; আনা না গেলে null */
export async function loadCourse(params: Promise<{ slug: string }>) {
  await requireStudent();
  const { slug } = await params;
  // লেকচার খোলার সময় এখনকার থেকে (D-96)
  await connection();
  const study = await getCourseStudy(slug);
  if (study.state === "missing") redirect(routes.courseDetail(slug));
  if (study.state === "failed") return null;
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return { ...study.data, locale, now: currentTime() };
}

export type LoadedCourse = NonNullable<Awaited<ReturnType<typeof loadCourse>>>;
