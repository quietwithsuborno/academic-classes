// D-04 আর D-05-এর filter-এর কোর্স: student-এর চলমান কোর্স আর তার বিষয়, চালু ভাষায়।

import { localize } from "@/lib/localized";
import type { Locale } from "@/lib/types";
import { getMockCourseSubjects } from "./course-subjects";
import { getMockCourses } from "./courses";
import { getMockEnrolledCourses } from "./enrolled-courses";

export async function getMockFilterCourses(locale: Locale) {
  const courses = new Map(getMockCourses().map((course) => [course.slug, course]));
  return (await getMockEnrolledCourses()).flatMap((enrolled) => {
    const course = courses.get(enrolled.courseSlug);
    if (!course || enrolled.status !== "active") return [];
    return [
      {
        slug: course.slug,
        name: localize(course.title, locale),
        subjects: getMockCourseSubjects(course.slug).map((subject) => ({ id: subject.id, name: localize(subject.name, locale) })),
      },
    ];
  });
}
