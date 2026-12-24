import type {
  ClassChanged,
  ClassChangePlan,
  ClassChangeRequest,
} from "@academic-classes/contracts/learning";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { changeGrade, findGradeClass } from "../catalog/index.js";
import { openCourse, readOutline } from "./course-outline.js";
import { courseOutlines, courseSubjects } from "./schema.js";
import { matchSubjects } from "./subject-match.js";
import {
  readSyllabus,
  removeParts,
  scheduleOf,
  setClassDates,
  subjectNames,
} from "./syllabus.js";

/**
 * Moves a draft to another class. Every subject belongs to one class, so each one of the course is
 * either replaced or removed. The course (Catalog) and the syllabus change in one transaction.
 */
@Injectable()
export class ClassChanger {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
  ) {}

  async plan(user: SignedInUser, courseId: string, gradeId: string): Promise<ClassChangePlan> {
    const { choices, nameOf } = await this.newClass(gradeId);
    return this.db.transaction(async (tx) => {
      const { course } = await openCourse(tx, user, courseId, {
        permissions: ["catalog.manageCourses"],
      });
      if (course.gradeId === gradeId) throw ApiError.invalid("gradeId");
      const [outline] = await tx
        .select({ version: courseOutlines.version })
        .from(courseOutlines)
        .where(eq(courseOutlines.courseId, courseId));
      const syllabus = await readSyllabus(tx, courseId);
      const subjects = syllabus.subjects.map(({ id, subjectId }) => {
        const chapters = syllabus.chapters.filter((chapter) => chapter.courseSubjectId === id);
        const inside = new Set(chapters.map((chapter) => chapter.id));
        return {
          id,
          name: nameOf(subjectId),
          chapters: chapters.length,
          lectures: syllabus.lectures.filter(({ chapterId }) => inside.has(chapterId)).length,
        };
      });
      const matches = matchSubjects(subjects, choices);
      return {
        version: course.version,
        outlineVersion: outline?.version ?? 0,
        subjects: subjects.map((subject) => ({
          ...subject,
          suggestion: matches.get(subject.id) ?? null,
        })),
        choices,
      };
    });
  }

  async change(
    user: SignedInUser,
    courseId: string,
    request: ClassChangeRequest,
  ): Promise<ClassChanged> {
    const { version, outlineVersion, gradeId, subjects: decisions } = request;
    const { qbClassId, choices } = await this.newClass(gradeId);
    const kept = decisions.flatMap(({ id, replacement }) =>
      replacement === null ? [] : [{ id, replacement }],
    );
    const removed = decisions.filter(({ replacement }) => replacement === null);
    const offered = new Set(choices.map(({ id }) => id));
    if (
      !kept.every(({ replacement }) => offered.has(replacement)) ||
      new Set(kept.map(({ replacement }) => replacement)).size < kept.length
    ) {
      throw ApiError.invalid("subjects");
    }

    return this.db.transaction(async (tx) => {
      const { course } = await openCourse(tx, user, courseId, {
        permissions: [
          "catalog.manageCourses",
          ...(removed.length > 0 ? (["catalog.deleteCourses"] as const) : []),
        ],
      });
      if (course.version !== version) throw new ApiError("VERSION_CONFLICT");
      if (course.gradeId === gradeId) throw ApiError.invalid("gradeId");
      const outline = await readOutline(tx, courseId, outlineVersion);
      const syllabus = await readSyllabus(tx, courseId);
      const own = new Set(syllabus.subjects.map(({ id }) => id));
      if (!decisions.every(({ id }) => own.has(id))) throw ApiError.invalid("subjects");
      if (decisions.length < own.size) throw new ApiError("SUBJECTS_UNDECIDED");

      const count = await removeParts(tx, syllabus, { subjects: removed.map(({ id }) => id) });
      for (const { id, replacement } of kept) {
        await tx
          .update(courseSubjects)
          .set({ subjectId: replacement, qbClassId })
          .where(eq(courseSubjects.id, id));
      }
      if (outline) {
        await tx
          .update(courseOutlines)
          .set({ qbClassId, version: outlineVersion + 1 })
          .where(eq(courseOutlines.courseId, courseId));
        await setClassDates(tx, courseId, scheduleOf(outline), null);
      }
      const newVersion = await changeGrade(tx, course, gradeId);
      await writeAudit(tx, {
        actorId: user.id,
        action: "course.classChanged",
        target: { type: "course", id: courseId },
        details: {
          from: course.gradeId,
          to: gradeId,
          subjects: syllabus.subjects.map(({ id, subjectId }) => ({
            id,
            from: subjectId,
            to: kept.find((one) => one.id === id)?.replacement ?? null,
          })),
          removed: count,
        },
      });
      return { version: newVersion, outlineVersion: outline ? outlineVersion + 1 : 0 };
    });
  }

  private async newClass(gradeId: string) {
    const qbClassId = await findGradeClass(this.db, gradeId);
    const list = await this.questionBank.classesAndSubjects();
    const found = list.classes.find(({ id, archived }) => id === qbClassId && !archived);
    if (!qbClassId || !found) throw ApiError.invalid("gradeId");
    return {
      qbClassId,
      nameOf: subjectNames(list),
      choices: found.subjects
        .filter(({ archived }) => !archived)
        .map(({ id, name }) => ({ id, name })),
    };
  }
}
