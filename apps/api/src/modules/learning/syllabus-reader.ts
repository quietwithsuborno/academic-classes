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
import { openSince } from "./course-outline.js";
import { asDraft, draftDates } from "./outline-draft.js";
import { readOutlineDraft } from "./outline-drafts.js";
import { courseOutlines } from "./schema.js";
import { readLectureLists, readSyllabus, subjectNames } from "./syllabus.js";

/** The syllabus as staff see it, with the videos and with the changes that wait. */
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
        const course = await findCourseClass(tx, courseId);
        if (!course) throw new ApiError("NOT_FOUND");
        const { qbClassId } = course;
        const [outline] = await tx
          .select()
          .from(courseOutlines)
          .where(eq(courseOutlines.courseId, courseId));
        if (!outline) {
          return {
            version: 0,
            draftVersion: 0,
            hasDraft: false,
            layout: 1,
            schedule: null,
            qbClassId,
            subjects: [],
          };
        }

        const syllabus = await readSyllabus(tx, courseId);
        const listsOf = await readLectureLists(
          tx,
          syllabus.lectures.map(({ id }) => id),
        );
        const draft = await readOutlineDraft(tx, courseId);
        const value = draft.value ?? asDraft(outline, syllabus, listsOf);
        const dates = draft.value
          ? draftDates(value, syllabus, openSince(course, outline))
          : new Map(syllabus.lectures.map((lecture) => [lecture.id, lecture]));
        const versions = new Map(
          [...syllabus.chapters, ...syllabus.lectures].map(({ id, version }) => [id, version]),
        );
        return {
          version: outline.version,
          draftVersion: draft.version,
          hasDraft: draft.value !== null,
          layout: value.layout,
          schedule: value.schedule,
          qbClassId,
          subjects: value.subjects.map((subject) => ({
            ...subject,
            name: nameOf(subject.subjectId),
            chapters: subject.chapters.map((chapter) => ({
              ...chapter,
              version: versions.get(chapter.id) ?? 0,
              lectures: chapter.lectures.map(({ parts, ...lecture }) => ({
                ...lecture,
                version: versions.get(lecture.id) ?? 0,
                opensAt: dates.get(lecture.id)?.opensAt?.toISOString() ?? null,
                opensAtByHand: dates.get(lecture.id)?.opensAtByHand ?? false,
                parts: parts.map(({ video, durationSeconds }) => ({
                  videoId: video,
                  durationSeconds,
                })),
              })),
            })),
          })),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
}
