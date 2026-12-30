import { getTranslations } from "next-intl/server";
import { LoadFailed } from "@/components/common/load-failed";
import { buildCourseCards } from "@/components/my-courses/course-cards";
import { EnrolledCourseList } from "@/components/my-courses/enrolled-course-list";
import type { Locale } from "@/i18n/config";
import { currentDayPart } from "@/lib/schedule-format";
import { getStudiedCourses } from "@/lib/study";
import type { Mascot } from "@/lib/types";
import { Greeting } from "./greeting";
import { SectionHeading } from "./section-heading";

/**
 * API-র সাথে Dashboard: স্বাগতম আর চলমান কোর্স। পরীক্ষা, হোমওয়ার্ক, নোটিশ আর অগ্রগতির অংশ (`DashboardPage`)
 * এখনো mock, আসল শিক্ষার্থীকে বানানো সংখ্যা দেখানো যায় না; যার যার API এলে এখানে ফিরবে।
 */
export async function CoursesDashboard({ name, mascot, locale }: { name: string; mascot: Mascot | null; locale: Locale }) {
  const [t, tm, courses] = await Promise.all([getTranslations("Dashboard"), getTranslations("MyCourses"), getStudiedCourses()]);
  const built = courses.state === "ok" ? await buildCourseCards(courses.data.filter(({ status }) => status === "active"), locale) : null;
  return (
    <div className="flex flex-col gap-4 lg:gap-[30px]">
      <Greeting title={t(`greeting.${currentDayPart()}`, { name })} mascot={mascot} tucked={false} />
      {built ? (
        <section aria-labelledby="your-courses-title" className="flex flex-col gap-3 lg:gap-4">
          <SectionHeading id="your-courses-title" title={t("yourCourses")} />
          <EnrolledCourseList courses={built.cards} labels={{ ...built.labels, empty: tm("emptyActive") }} />
        </section>
      ) : (
        <LoadFailed />
      )}
    </div>
  );
}
