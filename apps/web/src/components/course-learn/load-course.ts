import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale } from "next-intl/server";
import { routes } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { requireStudent } from "@/lib/mock-data/auth";
import { getMockCourseDetail } from "@/lib/mock-data/course-details";
import { getMockCourseLearning } from "@/lib/mock-data/course-learning";
import { currentTime } from "@/lib/schedule-format";

/** D-09 আর D-11-এর শুরু: student না হলে, কোর্স না থাকলে বা ভর্তি না হলে (→ P-03) এখানেই থামে */
export async function loadCourse(params: Promise<{ slug: string }>) {
  await requireStudent();
  const { slug } = await params;
  // লেকচার খোলার সময় এখনকার থেকে (D-96)
  await connection();
  const found = getMockCourseDetail(slug);
  if (!found) notFound();
  const learning = await getMockCourseLearning(slug);
  if (!learning) redirect(routes.courseDetail(slug));
  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return { course: found.course, learning, locale, now: currentTime() };
}

export type LoadedCourse = Awaited<ReturnType<typeof loadCourse>>;
