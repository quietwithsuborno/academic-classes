import type {
  CourseTotals,
  LectureVideo,
  PublicSyllabus,
} from "@academic-classes/contracts/public";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, inArray, isNull } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { findPublicCourse, isOnSite, publicCourseIds } from "../catalog/index.js";
import { chapters, courseOutlines, courseSubjects, lectureParts, lectures } from "./schema.js";
import { readLectureLists, readSyllabus, subjectNames } from "./syllabus.js";

/** The syllabus as everyone may see it. Nothing here reads the changes that wait. */
@Injectable()
export class PublicSyllabusReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
  ) {}

  async read(slug: string): Promise<PublicSyllabus> {
    const nameOf = subjectNames(await this.questionBank.classesAndSubjects());
    // From one moment, so a change in between cannot leave half of the old syllabus in it.
    return this.db.transaction(
      async (tx) => {
        const course = await findPublicCourse(tx, slug);
        if (!course) throw new ApiError("NOT_FOUND");
        const [outline] = await tx
          .select({ layout: courseOutlines.layout })
          .from(courseOutlines)
          .where(eq(courseOutlines.courseId, course.id));
        const syllabus = await readSyllabus(tx, course.id);
        const listsOf = await readLectureLists(
          tx,
          syllabus.lectures.map(({ id }) => id),
        );
        const chaptersOf = Map.groupBy(syllabus.chapters, (chapter) => chapter.courseSubjectId);
        const lecturesOf = Map.groupBy(syllabus.lectures, (lecture) => lecture.chapterId);
        const layout = outline?.layout ?? 1;
        return {
          layout,
          subjects: syllabus.subjects.map(({ id, subjectId }) => ({
            id,
            name: nameOf(subjectId),
            chapters: (chaptersOf.get(id) ?? []).map((chapter) => ({
              id: chapter.id,
              title: chapter.title,
              lectures: (lecturesOf.get(chapter.id) ?? []).map((lecture) => {
                const { parts, topics } = listsOf(lecture.id);
                return {
                  id: lecture.id,
                  title: lecture.title,
                  isFree: lecture.isFree,
                  // The dates stay in the database when a course changes to another layout.
                  opensAt: (layout === 3 && lecture.opensAt?.toISOString()) || null,
                  parts: parts.length,
                  durationSeconds: totalSeconds(parts),
                  topics,
                };
              }),
            })),
          })),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async totals(): Promise<CourseTotals> {
    const ids = await publicCourseIds(this.db);
    const rows = await this.db
      .select({
        courseId: courseOutlines.courseId,
        layout: courseOutlines.layout,
        lectures: count(lectures.id),
      })
      .from(courseOutlines)
      .leftJoin(
        courseSubjects,
        and(eq(courseSubjects.courseId, courseOutlines.courseId), isNull(courseSubjects.removedAt)),
      )
      .leftJoin(
        chapters,
        and(eq(chapters.courseSubjectId, courseSubjects.id), isNull(chapters.removedAt)),
      )
      .leftJoin(lectures, and(eq(lectures.chapterId, chapters.id), isNull(lectures.removedAt)))
      .where(inArray(courseOutlines.courseId, ids))
      .groupBy(courseOutlines.courseId);
    return { courses: rows };
  }

  /**
   * The only way for a student to get to the video of a lecture. A free one can be watched before
   * its date: it is there to show the course to people who have not bought it.
   */
  async video(lectureId: string): Promise<LectureVideo> {
    const [lecture] = await this.db
      .select({ courseId: courseSubjects.courseId, isFree: lectures.isFree })
      .from(lectures)
      .innerJoin(chapters, eq(chapters.id, lectures.chapterId))
      .innerJoin(courseSubjects, eq(courseSubjects.id, chapters.courseSubjectId))
      .where(and(eq(lectures.id, lectureId), isNull(lectures.removedAt)));
    if (!lecture || !(await isOnSite(this.db, lecture.courseId))) throw new ApiError("NOT_FOUND");
    // Whoever has the course may watch it too. That check comes here, together with enrolment.
    if (!lecture.isFree) throw new ApiError("LECTURE_LOCKED");

    const parts = await this.db
      .select({ videoId: lectureParts.videoRef })
      .from(lectureParts)
      .where(eq(lectureParts.lectureId, lectureId))
      .orderBy(lectureParts.position);
    if (parts.length === 0) throw new ApiError("NOT_FOUND");
    return { videoIds: parts.map(({ videoId }) => videoId) };
  }
}

/** Empty when a length is missing: a total that is too short would mislead. */
function totalSeconds(parts: { durationSeconds: number | null }[]): number | null {
  const lengths = parts.map(({ durationSeconds }) => durationSeconds).filter((n) => n !== null);
  if (lengths.length === 0 || lengths.length < parts.length) return null;
  return lengths.reduce((sum, seconds) => sum + seconds, 0);
}
