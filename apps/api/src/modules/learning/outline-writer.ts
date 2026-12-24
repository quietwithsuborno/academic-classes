import { isDeepStrictEqual } from "node:util";
import type { OutlineDraft } from "@academic-classes/contracts/learning";
import type { Transaction } from "@academic-classes/db";
import { eq, inArray } from "drizzle-orm";
import { writeAudit } from "../../infrastructure/audit.js";
import { draftDates, lecturesOf } from "./outline-draft.js";
import {
  chapters,
  courseOutlines,
  courseSubjects,
  lectureParts,
  lectures,
  lectureTopics,
} from "./schema.js";
import {
  addTopics,
  addVideos,
  placeIn,
  scheduleColumns,
  type Syllabus,
} from "./syllabus.js";

type Current = {
  outline: typeof courseOutlines.$inferSelect;
  syllabus: Syllabus;
  /** The same as a draft, to see what is different. */
  live: OutlineDraft;
};

/**
 * Puts a complete draft on the site. It holds everything that is there now, so nothing is removed.
 * New rows get their id from the database, never the one the page made up.
 */
export async function writeOutline(
  tx: Transaction,
  actorId: string,
  { outline, syllabus, live }: Current,
  next: OutlineDraft,
  now: Date | null,
) {
  const { courseId, qbClassId } = outline;
  const dates = draftDates(next, syllabus, now);
  const oldSubjects = new Set(syllabus.subjects.map(({ id }) => id));
  const oldChapters = new Map(syllabus.chapters.map((chapter) => [chapter.id, chapter]));
  const oldLectures = new Map(syllabus.lectures.map((lecture) => [lecture.id, lecture]));
  const oldValues = new Map(lecturesOf(live).map((lecture) => [lecture.id, lecture]));

  // Two rows may have the same place until the transaction ends.
  const subjectIds: string[] = [];
  for (const [position, subject] of next.subjects.entries()) {
    const { subjectId } = subject;
    const courseSubjectId = oldSubjects.has(subject.id)
      ? subject.id
      : await idOf(
          tx
            .insert(courseSubjects)
            .values({ courseId, qbClassId, subjectId, position })
            .returning({ id: courseSubjects.id }),
        );
    subjectIds.push(courseSubjectId);

    const chapterIds: string[] = [];
    for (const [position, { id, title, lectures: inChapter }] of subject.chapters.entries()) {
      const old = oldChapters.get(id);
      const chapterId = old
        ? id
        : await idOf(
            tx
              .insert(chapters)
              .values({ courseSubjectId, title, position })
              .returning({ id: chapters.id }),
          );
      if (old && !isDeepStrictEqual(old.title, title)) {
        await tx
          .update(chapters)
          .set({ title, version: old.version + 1 })
          .where(eq(chapters.id, id));
      }
      chapterIds.push(chapterId);
      await writeLectures(chapterId, inChapter);
    }
    await tx
      .update(chapters)
      .set({ position: placeIn(chapterIds, chapters.id) })
      .where(inArray(chapters.id, chapterIds));
  }
  await tx
    .update(courseSubjects)
    .set({ position: placeIn(subjectIds, courseSubjects.id) })
    .where(inArray(courseSubjects.id, subjectIds));
  await tx
    .update(courseOutlines)
    .set({ layout: next.layout, ...scheduleColumns(next.schedule), version: outline.version + 1 })
    .where(eq(courseOutlines.courseId, courseId));

  async function writeLectures(chapterId: string, inChapter: ReturnType<typeof lecturesOf>) {
    const timeOf = (id: string) => dates.get(id) ?? { opensAt: null, opensAtByHand: false };
    const added = inChapter
      .map((lecture, position) => ({ ...lecture, position }))
      .filter(({ id }) => !oldLectures.has(id));
    const newIds = new Map<number | null, string>();
    if (added.length > 0) {
      const rows = await tx
        .insert(lectures)
        .values(
          added.map(({ id, title, isFree, position }) => ({
            chapterId,
            title,
            isFree,
            position,
            ...timeOf(id),
          })),
        )
        .returning({ id: lectures.id, position: lectures.position });
      for (const { id, position } of rows) newIds.set(position, id);
      const withIds = added.map((lecture) => ({
        ...lecture,
        lectureId: newIds.get(lecture.position) ?? "",
      }));
      await addVideos(tx, withIds);
      await addTopics(tx, withIds);
      for (const { lectureId, isFree } of withIds) {
        if (isFree) await auditLecture("lecture.freeChanged", lectureId, false, true);
      }
    }

    const ids = inChapter.map(({ id }, position) => newIds.get(position) ?? id);
    await tx
      .update(lectures)
      .set({ chapterId, position: placeIn(ids, lectures.id) })
      .where(inArray(lectures.id, ids));

    for (const lecture of inChapter) {
      const { id, title, isFree, parts, topics } = lecture;
      const [old, oldValue] = [oldLectures.get(id), oldValues.get(id)];
      if (!old || !oldValue) continue;
      if (!isDeepStrictEqual(oldValue.parts, parts)) {
        await tx.delete(lectureParts).where(eq(lectureParts.lectureId, id));
        await addVideos(tx, [{ lectureId: id, parts }]);
        await auditLecture("lecture.videoChanged", id, oldValue.parts, parts);
      }
      if (!isDeepStrictEqual(oldValue.topics, topics)) {
        await tx.delete(lectureTopics).where(eq(lectureTopics.lectureId, id));
        await addTopics(tx, [{ lectureId: id, topics }]);
      }
      if (old.isFree !== isFree) {
        await auditLecture("lecture.freeChanged", id, old.isFree, isFree);
      }
      const time = timeOf(id);
      if (
        !isDeepStrictEqual(oldValue, lecture) ||
        old.opensAt?.getTime() !== time.opensAt?.getTime()
      ) {
        await tx
          .update(lectures)
          .set({ title, isFree, ...time, version: old.version + 1 })
          .where(eq(lectures.id, id));
      }
    }
  }

  function auditLecture(
    action: "lecture.freeChanged" | "lecture.videoChanged",
    lectureId: string,
    from: unknown,
    to: unknown,
  ) {
    return writeAudit(tx, {
      actorId,
      action,
      target: { type: "course", id: courseId },
      details: { lectureId, from, to },
    });
  }
}

async function idOf(insert: PromiseLike<{ id: string }[]>): Promise<string> {
  const [row] = await insert;
  if (!row) throw new Error("The row was not saved");
  return row.id;
}
