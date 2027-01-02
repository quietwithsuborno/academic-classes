import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import type { StudentList } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { formatRecentMoment } from "@/lib/schedule-format";

/** তালিকায় এর বেশি কোর্সের নাম লেখা হয় না (SU-B05) */
const MOST_COURSES = 3;

export type StudentRow = {
  id: string;
  name: string;
  email: string;
  isClosed: boolean;
  /** শিক্ষার্থী না দিলে null */
  grade: string | null;
  enrolled: string;
  /** প্রতি লাইনে একটা; বেশি হলে শেষ লাইনে "আরও ২টা" */
  courses: string[];
  lastLogin: string;
};

/** G-31-এর সারি, লেখা server-এ তৈরি */
export async function buildStudentRows({ students }: StudentList, locale: Locale): Promise<StudentRow[]> {
  const t = await getTranslations("StudentAdmin");
  return students.map(({ id, name, email, status, grade, courses, lastLoginAt }) => {
    const rest = courses.length - MOST_COURSES;
    return {
      id,
      name,
      email,
      isClosed: status === "suspended",
      grade: grade && localize(grade.name, locale),
      enrolled: t("enrolled", { count: courses.length }),
      courses: [
        ...courses.slice(0, MOST_COURSES).map(({ title }) => localize(title, locale)),
        ...(rest > 0 ? [t("moreCourses", { count: rest })] : []),
      ],
      lastLogin: formatRecentMoment(lastLoginAt, locale),
    };
  });
}
