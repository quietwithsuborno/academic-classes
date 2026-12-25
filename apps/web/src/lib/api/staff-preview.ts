import type { CoursePageData } from "@/lib/public-site";
import { type ApiSyllabus, getMentors, toCoursePage } from "@/lib/public-site";
import { type CourseForStaff, loadStaffGrades } from "./staff";

/** "যেমন দেখাবে"-র তথ্য: শেষ জমা হওয়া লেখা, সাইটে না গেলেও, public page-এর রূপে */
export async function toCoursePreview({ course, outline }: CourseForStaff): Promise<{
  data: CoursePageData;
  hasPrice: boolean;
  lectureVideos: Record<string, string[]>;
}> {
  const [mentors, grades] = await Promise.all([getMentors(), course.access === "manage" ? loadStaffGrades() : null]);
  const { content, listing, image } = course.drafts;
  const { title, priceTaka, mentorIds, display } = listing ?? course;
  const { description, features, faqs } = content ?? course;
  const lectures = outline.subjects.flatMap(({ chapters }) => chapters.flatMap((chapter) => chapter.lectures));
  const seconds = (parts: (typeof lectures)[number]["parts"]) =>
    parts.length > 0 && parts.every((part) => part.durationSeconds !== null)
      ? parts.reduce((sum, part) => sum + (part.durationSeconds ?? 0), 0)
      : null;
  const syllabus: ApiSyllabus = {
    layout: outline.layout,
    subjects: outline.subjects.map(({ id, name, chapters }) => ({
      id,
      name,
      chapters: chapters.map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        lectures: chapter.lectures.map((lecture) => ({
          id: lecture.id,
          title: lecture.title,
          isFree: lecture.isFree,
          opensAt: outline.layout === 3 ? lecture.opensAt : null,
          parts: lecture.parts.length,
          durationSeconds: seconds(lecture.parts),
          topics: lecture.topics,
        })),
      })),
    })),
  };
  return {
    data: toCoursePage(
      {
        id: course.id,
        slug: course.slug ?? "",
        title,
        grade: { ...course.grade, slug: grades?.find(({ id }) => id === course.grade.id)?.slug ?? "" },
        priceTaka: priceTaka ?? 0,
        description: description ?? { bn: "" },
        // ছবি ছাড়া কোর্সে ফাঁকা জায়গা দেখায়
        image: (listing ? image : course.image) ?? { url: "", width: 0, height: 0 },
        overviewVideoId: content ? content.overviewVideo : course.overviewVideoId,
        features,
        faqs,
        display,
        mentorIds,
      },
      syllabus,
      mentors,
    ),
    hasPrice: priceTaka !== null,
    lectureVideos: Object.fromEntries(lectures.map(({ id, parts }) => [id, parts.map(({ videoId }) => videoId)])),
  };
}
