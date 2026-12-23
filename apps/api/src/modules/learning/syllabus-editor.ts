import { isDeepStrictEqual } from "node:util";
import type { Version } from "@academic-classes/contracts/catalog";
import type { Permission } from "@academic-classes/contracts/identity";
import type {
  ChapterRequest,
  LayoutRequest,
  LectureFreeRequest,
  LectureRequest,
  NewChaptersRequest,
  NewLecturesRequest,
  NewSubjectRequest,
  OrderRequest,
  ScheduleRequest,
} from "@academic-classes/contracts/learning";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database, LocalizedText, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq, inArray, max } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit, writeAuditOfFields } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { lockDraft, readOutline, startOutline } from "./draft-outline.js";
import {
  chapters,
  courseOutlines,
  courseSubjects,
  lectureParts,
  lectures,
  lectureTopics,
} from "./schema.js";
import {
  placeIn,
  readLectureLists,
  readSyllabus,
  removeParts,
  scheduleColumns,
  scheduleOf,
  setClassDates,
  type Syllabus,
} from "./syllabus.js";

type Outline = typeof courseOutlines.$inferSelect;
type Part = "subject" | "chapter" | "lecture";
type Video = { video: string; durationSeconds: number | null };

const course = (id: string) => ({ type: "course", id }) as const;

/**
 * Changes to the syllabus of a draft. What is where (adding, order, removing, dates) goes by the
 * version of the whole syllabus. The text of one chapter or lecture goes by its own version, so two
 * people can write in two lectures at the same time.
 */
@Injectable()
export class SyllabusEditor {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
  ) {}

  setLayout(user: SignedInUser, courseId: string, { version, layout }: LayoutRequest) {
    return this.changeOutline(
      user,
      courseId,
      version,
      async (tx, { outline }) => {
        await writeAudit(tx, {
          actorId: user.id,
          action: "syllabus.changed",
          target: course(courseId),
          details: { layout: { from: outline.layout, to: layout } },
        });
        return { layout };
      },
      "catalog.manageCourses",
    );
  }

  setSchedule(user: SignedInUser, courseId: string, { version, schedule }: ScheduleRequest) {
    return this.changeOutline(user, courseId, version, async (tx, { outline }) => {
      await writeAudit(tx, {
        actorId: user.id,
        action: "syllabus.changed",
        target: course(courseId),
        details: { schedule: { from: scheduleOf(outline), to: schedule } },
      });
      return scheduleColumns(schedule);
    });
  }

  /** Not for Teachers: the subjects of a course decide which questions its Teacher sees. */
  async addSubject(user: SignedInUser, courseId: string, request: NewSubjectRequest) {
    const { version, subjectId } = request;
    const { classes } = await this.questionBank.classesAndSubjects();
    return this.changeOutline(
      user,
      courseId,
      version,
      async (tx, { outline: { qbClassId }, syllabus }) => {
        const offered = classes.find(({ id }) => id === qbClassId)?.subjects ?? [];
        if (
          !offered.some(({ id, archived }) => id === subjectId && !archived) ||
          syllabus.subjects.some((subject) => subject.subjectId === subjectId)
        ) {
          throw ApiError.invalid("subjectId");
        }
        await tx.insert(courseSubjects).values({
          courseId,
          subjectId,
          qbClassId,
          position: await this.nextPlace(tx, courseSubjects, courseSubjects.courseId, courseId),
        });
        await writeAudit(tx, {
          actorId: user.id,
          action: "syllabus.changed",
          target: course(courseId),
          details: { added: "subject", subjectId },
        });
      },
      "catalog.manageCourses",
    );
  }

  addChapters(user: SignedInUser, courseId: string, request: NewChaptersRequest) {
    const { version, courseSubjectId, titles } = request;
    return this.changeOutline(user, courseId, version, async (tx, { syllabus }) => {
      find(syllabus.subjects, courseSubjectId);
      const place = await this.nextPlace(tx, chapters, chapters.courseSubjectId, courseSubjectId);
      await tx
        .insert(chapters)
        .values(titles.map((title, index) => ({ courseSubjectId, title, position: place + index })));
      await writeAudit(tx, {
        actorId: user.id,
        action: "syllabus.changed",
        target: course(courseId),
        details: { added: "chapters", courseSubjectId, count: titles.length },
      });
    });
  }

  addLectures(user: SignedInUser, courseId: string, request: NewLecturesRequest) {
    const { version, chapterId, lectures: added } = request;
    return this.changeOutline(user, courseId, version, async (tx, { syllabus }) => {
      find(syllabus.chapters, chapterId);
      const place = await this.nextPlace(tx, lectures, lectures.chapterId, chapterId);
      const rows = await tx
        .insert(lectures)
        .values(added.map(({ title }, index) => ({ chapterId, title, position: place + index })))
        .returning({ id: lectures.id, position: lectures.position });
      const idAt = new Map(rows.map(({ id, position }) => [position, id]));
      await addVideos(
        tx,
        added.map(({ parts }, index) => ({ lectureId: idAt.get(place + index) ?? "", parts })),
      );
      await writeAudit(tx, {
        actorId: user.id,
        action: "syllabus.changed",
        target: course(courseId),
        details: { added: "lectures", chapterId, count: added.length },
      });
    });
  }

  setOrder(user: SignedInUser, courseId: string, request: OrderRequest) {
    const { ids } = request;
    return this.changeOutline(user, courseId, request.version, async (tx, { syllabus }) => {
      switch (request.of) {
        case "subjects":
          expectAll(ids, syllabus.subjects);
          await tx
            .update(courseSubjects)
            .set({ position: placeIn(ids, courseSubjects.id) })
            .where(inArray(courseSubjects.id, ids));
          break;
        case "chapters": {
          const { id } = find(syllabus.subjects, request.courseSubjectId);
          expectAll(ids, syllabus.chapters.filter(({ courseSubjectId }) => courseSubjectId === id));
          await tx
            .update(chapters)
            .set({ position: placeIn(ids, chapters.id) })
            .where(inArray(chapters.id, ids));
          break;
        }
        case "lectures": {
          const { id: chapterId } = find(syllabus.chapters, request.chapterId);
          expectAll(
            ids,
            syllabus.lectures.filter((lecture) => lecture.chapterId === chapterId),
            syllabus.lectures,
          );
          await tx
            .update(lectures)
            .set({ chapterId, position: placeIn(ids, lectures.id) })
            .where(inArray(lectures.id, ids));
          break;
        }
      }
      await writeAuditOfFields(
        tx,
        { actorId: user.id, action: "syllabus.changed", target: course(courseId) },
        [`order of ${request.of}`],
      );
    });
  }

  /** With everything in it. The rows stay in the database. */
  remove(user: SignedInUser, courseId: string, part: Part, id: string, version: number) {
    return this.changeOutline(
      user,
      courseId,
      version,
      async (tx, { syllabus }) => {
        const list = `${part}s` as const;
        const removed = find<{ id: string; title?: LocalizedText; subjectId?: string }>(
          syllabus[list],
          id,
        );
        const count = await removeParts(tx, syllabus, { [list]: [id] });
        await writeAudit(tx, {
          actorId: user.id,
          action: "syllabus.removed",
          target: course(courseId),
          details: { part, id, title: removed.title, subjectId: removed.subjectId, ...count },
        });
      },
      "catalog.deleteCourses",
    );
  }

  saveChapter(user: SignedInUser, courseId: string, chapterId: string, request: ChapterRequest) {
    const { version, title } = request;
    return this.db.transaction(async (tx): Promise<Version> => {
      await lockDraft(tx, user, courseId);
      const chapter = find((await readSyllabus(tx, courseId)).chapters, chapterId);
      if (chapter.version !== version) throw new ApiError("VERSION_CONFLICT");
      if (isDeepStrictEqual(chapter.title, title)) return { version };

      await tx
        .update(chapters)
        .set({ title, version: version + 1 })
        .where(eq(chapters.id, chapterId));
      await this.auditText(tx, user, courseId, [`chapter ${chapterId} title`]);
      return { version: version + 1 };
    });
  }

  saveLecture(user: SignedInUser, courseId: string, lectureId: string, request: LectureRequest) {
    const { version, title, topics } = request;
    return this.db.transaction(async (tx): Promise<Version> => {
      const { firstPublishedAt } = await lockDraft(tx, user, courseId);
      const lecture = find((await readSyllabus(tx, courseId)).lectures, lectureId);
      if (lecture.version !== version) throw new ApiError("VERSION_CONFLICT");
      const lists = (await readLectureLists(tx, [lectureId]))(lectureId);

      const parts = request.parts.map(({ video, durationSeconds }) => ({
        videoId: video,
        durationSeconds,
      }));
      const typedTime = request.opensAt === null ? null : new Date(request.opensAt);
      const oldTypedTime = lecture.opensAtByHand ? lecture.opensAt : null;
      const changed = {
        title: !isDeepStrictEqual(lecture.title, title),
        topics: !isDeepStrictEqual(lists.topics, topics),
        parts: !isDeepStrictEqual(lists.parts, parts),
        opensAt: typedTime?.getTime() !== oldTypedTime?.getTime(),
      };
      if (!Object.values(changed).includes(true)) return { version };

      const target = course(courseId);
      if (changed.topics) {
        await tx.delete(lectureTopics).where(eq(lectureTopics.lectureId, lectureId));
        if (topics.length > 0) {
          await tx
            .insert(lectureTopics)
            .values(topics.map((text, position) => ({ lectureId, position, text })));
        }
      }
      if (changed.parts) {
        await tx.delete(lectureParts).where(eq(lectureParts.lectureId, lectureId));
        await addVideos(tx, [{ lectureId, parts: request.parts }]);
        await writeAudit(tx, {
          actorId: user.id,
          action: "lecture.videoChanged",
          target,
          details: { lectureId, from: lists.parts, to: parts },
        });
      }
      await tx
        .update(lectures)
        .set({
          title,
          version: version + 1,
          ...(changed.opensAt && { opensAt: typedTime, opensAtByHand: typedTime !== null }),
        })
        .where(eq(lectures.id, lectureId));
      if (changed.opensAt) {
        await writeAudit(tx, {
          actorId: user.id,
          action: "syllabus.changed",
          target,
          details: { lectureId, opensAt: { from: oldTypedTime, to: typedTime } },
        });
        // Without a typed time it gets its class back.
        const [outline] = await tx
          .select()
          .from(courseOutlines)
          .where(eq(courseOutlines.courseId, courseId));
        const schedule = outline ? scheduleOf(outline) : null;
        await setClassDates(tx, courseId, schedule, seen(firstPublishedAt));
      }
      await this.auditText(tx, user, courseId, [
        ...(changed.title ? [`lecture ${lectureId} title`] : []),
        ...(changed.topics ? [`lecture ${lectureId} topics`] : []),
      ]);
      return { version: version + 1 };
    });
  }

  /** A decision about money, so not for Teachers. */
  setFree(user: SignedInUser, courseId: string, lectureId: string, request: LectureFreeRequest) {
    const { version, isFree } = request;
    return this.db.transaction(async (tx): Promise<Version> => {
      await lockDraft(tx, user, courseId, "catalog.manageCourses");
      const lecture = find((await readSyllabus(tx, courseId)).lectures, lectureId);
      if (lecture.version !== version) throw new ApiError("VERSION_CONFLICT");
      if (lecture.isFree === isFree) return { version };

      await tx
        .update(lectures)
        .set({ isFree, version: version + 1 })
        .where(eq(lectures.id, lectureId));
      await writeAudit(tx, {
        actorId: user.id,
        action: "lecture.freeChanged",
        target: course(courseId),
        details: { lectureId, from: lecture.isFree, to: isFree },
      });
      return { version: version + 1 };
    });
  }

  /** `run` may return new values for the outline itself. */
  private changeOutline(
    user: SignedInUser,
    courseId: string,
    version: number,
    run: (
      tx: Transaction,
      current: { outline: Outline; syllabus: Syllabus },
    ) => Promise<Partial<Outline> | void>,
    ...permissions: Permission[]
  ): Promise<Version> {
    return this.db.transaction(async (tx) => {
      const { firstPublishedAt } = await lockDraft(tx, user, courseId, ...permissions);
      const outline =
        (await readOutline(tx, courseId, version)) ?? (await startOutline(tx, courseId));
      const values = await run(tx, { outline, syllabus: await readSyllabus(tx, courseId) });
      await tx
        .update(courseOutlines)
        .set({ ...values, version: version + 1 })
        .where(eq(courseOutlines.courseId, courseId));
      const schedule = scheduleOf({ ...outline, ...values });
      await setClassDates(tx, courseId, schedule, seen(firstPublishedAt));
      return { version: version + 1 };
    });
  }

  private auditText(tx: Transaction, user: SignedInUser, courseId: string, fields: string[]) {
    return writeAuditOfFields(
      tx,
      { actorId: user.id, action: "syllabus.changed", target: course(courseId) },
      fields,
    );
  }

  private async nextPlace(
    tx: Transaction,
    table: typeof courseSubjects | typeof chapters | typeof lectures,
    parent: AnyPgColumn,
    parentId: string,
  ) {
    const [row] = await tx
      .select({ last: max(table.position) })
      .from(table)
      .where(eq(parent, parentId));
    return (row?.last ?? -1) + 1;
  }
}

/** Only for a course that has been on the site: see classDates(). */
const seen = (firstPublishedAt: Date | null) => (firstPublishedAt ? new Date() : null);

/** An id of another course is not found either. */
function find<T extends { id: string }>(items: T[], id: string): T {
  const item = items.find((one) => one.id === id);
  if (!item) throw new ApiError("NOT_FOUND");
  return item;
}

/** The new order has to name every one of `needed`, and nothing outside `allowed`. */
function expectAll(ids: string[], needed: { id: string }[], allowed = needed) {
  const given = new Set(ids);
  const known = new Set(allowed.map(({ id }) => id));
  if (!needed.every(({ id }) => given.has(id)) || !ids.every((id) => known.has(id))) {
    throw ApiError.invalid("ids");
  }
}

async function addVideos(tx: Transaction, items: { lectureId: string; parts: Video[] }[]) {
  const rows = items.flatMap(({ lectureId, parts }) =>
    parts.map(({ video, durationSeconds }, position) => ({
      lectureId,
      position,
      provider: "youtube" as const,
      videoRef: video,
      durationSeconds,
    })),
  );
  // Drizzle refuses an empty list.
  if (rows.length > 0) await tx.insert(lectureParts).values(rows);
}
