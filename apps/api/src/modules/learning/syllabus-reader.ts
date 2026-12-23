import type { Outline } from "@academic-classes/contracts/learning";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { courseAccess, findCourseClass } from "../catalog/index.js";
import { courseOutlines } from "./schema.js";
import { readLectureLists, readSyllabus, scheduleOf, subjectNames } from "./syllabus.js";

/** The syllabus as staff see it, with the videos. */
@Injectable()
export class SyllabusReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
  ) {}

  async read(user: SignedInUser, courseId: string): Promise<Outline> {
    const nameOf = subjectNames(await this.questionBank.classesAndSubjects());
    // From one moment, so everything belongs to the version number next to it.
    return this.db.transaction(
      async (tx) => {
        await courseAccess(tx, user, courseId);
        const qbClassId = await findCourseClass(tx, courseId);
        if (!qbClassId) throw new ApiError("NOT_FOUND");
        const [outline] = await tx
          .select()
          .from(courseOutlines)
          .where(eq(courseOutlines.courseId, courseId));
        if (!outline) return { version: 0, layout: 1, schedule: null, qbClassId, subjects: [] };

        const syllabus = await readSyllabus(tx, courseId);
        const listsOf = await readLectureLists(
          tx,
          syllabus.lectures.map(({ id }) => id),
        );
        const lecturesOf = Map.groupBy(syllabus.lectures, ({ chapterId }) => chapterId);
        const chaptersOf = Map.groupBy(syllabus.chapters, (chapter) => chapter.courseSubjectId);
        return {
          version: outline.version,
          layout: outline.layout,
          schedule: scheduleOf(outline),
          qbClassId,
          subjects: syllabus.subjects.map(({ id, subjectId }) => ({
            id,
            subjectId,
            name: nameOf(subjectId),
            chapters: (chaptersOf.get(id) ?? []).map((chapter) => ({
              ...chapter,
              lectures: (lecturesOf.get(chapter.id) ?? []).map((lecture) => ({
                ...lecture,
                ...listsOf(lecture.id),
                opensAt: lecture.opensAt?.toISOString() ?? null,
              })),
            })),
          })),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
}
