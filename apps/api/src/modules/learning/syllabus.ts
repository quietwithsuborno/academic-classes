import { type Schedule, weekDays } from "@academic-classes/contracts/learning";
import type { QbClassList } from "@academic-classes/contracts/question-bank";
import type { Database, LocalizedText, Transaction } from "@academic-classes/db";
import { and, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { classDates } from "./class-dates.js";
import {
  chapters,
  type courseOutlines,
  courseSubjects,
  lectureParts,
  lectures,
  lectureTopics,
} from "./schema.js";

// What reading and changing a syllabus have in common.

export type Syllabus = Awaited<ReturnType<typeof readSyllabus>>;

/** Everything of a course that was not removed, in order. An id that is not here is not its own. */
export async function readSyllabus(db: Pick<Database, "select">, courseId: string) {
  // One after the other: a transaction has only one connection.
  const ofCourse = eq(courseSubjects.courseId, courseId);
  const subjectRows = await db
    .select({ id: courseSubjects.id, subjectId: courseSubjects.subjectId })
    .from(courseSubjects)
    .where(and(ofCourse, isNull(courseSubjects.removedAt)))
    .orderBy(courseSubjects.position);
  const chapterRows = await db
    .select({
      id: chapters.id,
      courseSubjectId: chapters.courseSubjectId,
      title: chapters.title,
      version: chapters.version,
    })
    .from(chapters)
    .innerJoin(courseSubjects, eq(courseSubjects.id, chapters.courseSubjectId))
    .where(and(ofCourse, isNull(chapters.removedAt)))
    .orderBy(courseSubjects.position, chapters.position);
  const lectureRows = await db
    .select({
      id: lectures.id,
      chapterId: lectures.chapterId,
      title: lectures.title,
      isFree: lectures.isFree,
      opensAt: lectures.opensAt,
      opensAtByHand: lectures.opensAtByHand,
      version: lectures.version,
    })
    .from(lectures)
    .innerJoin(chapters, eq(chapters.id, lectures.chapterId))
    .innerJoin(courseSubjects, eq(courseSubjects.id, chapters.courseSubjectId))
    .where(and(ofCourse, isNull(lectures.removedAt)))
    .orderBy(courseSubjects.position, chapters.position, lectures.position);
  return { subjects: subjectRows, chapters: chapterRows, lectures: lectureRows };
}

/** The videos and topics of these lectures, in order. */
export async function readLectureLists(db: Pick<Database, "select">, lectureIds: string[]) {
  const parts = await db
    .select({
      lectureId: lectureParts.lectureId,
      videoId: lectureParts.videoRef,
      durationSeconds: lectureParts.durationSeconds,
    })
    .from(lectureParts)
    .where(inArray(lectureParts.lectureId, lectureIds))
    .orderBy(lectureParts.position);
  const topics = await db
    .select({ lectureId: lectureTopics.lectureId, text: lectureTopics.text })
    .from(lectureTopics)
    .where(inArray(lectureTopics.lectureId, lectureIds))
    .orderBy(lectureTopics.position);
  const partsOf = Map.groupBy(parts, ({ lectureId }) => lectureId);
  const topicsOf = Map.groupBy(topics, ({ lectureId }) => lectureId);
  return (lectureId: string) => ({
    parts: (partsOf.get(lectureId) ?? []).map(({ videoId, durationSeconds }) => ({
      videoId,
      durationSeconds,
    })),
    topics: (topicsOf.get(lectureId) ?? []).map(({ text }) => text),
  });
}

/** The subjects that can be added to a course of this class. */
export const offeredSubjects = (classes: QbClassList["classes"], qbClassId: string) =>
  new Set(
    (classes.find(({ id }) => id === qbClassId)?.subjects ?? [])
      .filter(({ archived }) => !archived)
      .map(({ id }) => id),
  );

/** Gives the name of a Question Bank subject, archived ones too. */
export function subjectNames({ classes }: QbClassList) {
  const names = new Map(
    classes.flatMap(({ subjects }) => subjects.map(({ id, name }) => [id, name] as const)),
  );
  return (subjectId: string) => {
    const name = names.get(subjectId);
    // They are never deleted, and only known ones can be added.
    if (!name) throw new Error(`The Question Bank does not know subject ${subjectId}`);
    return name;
  };
}

type Outline = typeof courseOutlines.$inferSelect;
type ScheduleColumns = Pick<Outline, "scheduleStartsOn" | "scheduleTime" | "scheduleDays">;

export function scheduleOf(outline: ScheduleColumns): Schedule | null {
  const { scheduleStartsOn: startsOn, scheduleTime, scheduleDays } = outline;
  if (startsOn === null || scheduleTime === null || scheduleDays === null) return null;
  return {
    startsOn,
    time: scheduleTime.slice(0, 5),
    days: weekDays.filter((_, bit) => scheduleDays & (1 << bit)),
  };
}

export const scheduleColumns = (schedule: Schedule | null): ScheduleColumns => ({
  scheduleStartsOn: schedule?.startsOn ?? null,
  scheduleTime: schedule?.time ?? null,
  scheduleDays: schedule?.days.reduce((bits, day) => bits | (1 << weekDays.indexOf(day)), 0) ?? null,
});

const listOf = (values: (string | null)[]): SQL =>
  sql`array[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]`;

/** The place of a row in `ids`, starting at 0. */
export const placeIn = (ids: string[], id: AnyPgColumn) =>
  sql`array_position(${listOf(ids)}::uuid[], ${id}) - 1`;

/** Call it after every change of the order, the lectures or the weekly classes. */
export async function setClassDates(
  tx: Transaction,
  courseId: string,
  schedule: Schedule | null,
  now: Date | null,
) {
  const { lectures: all } = await readSyllabus(tx, courseId);
  const dates = classDates(all, schedule, now);
  const moved = all
    .map(({ id, opensAt }, index) => ({ id, from: opensAt, to: dates[index] ?? null }))
    .filter(({ from, to }) => from?.getTime() !== to?.getTime());
  if (moved.length === 0) return;
  await tx.execute(sql`
    update ${lectures} set opens_at = dates.opens_at
    from unnest(
      ${listOf(moved.map(({ id }) => id))}::uuid[],
      ${listOf(moved.map(({ to }) => to?.toISOString() ?? null))}::timestamptz[]
    ) as dates(id, opens_at)
    where ${lectures}.id = dates.id`);
}

/** Takes subjects, chapters or lectures off, with everything in them. Nothing is deleted. */
export async function removeParts(
  tx: Transaction,
  syllabus: Syllabus,
  parts: { subjects?: string[]; chapters?: string[]; lectures?: string[] },
) {
  const subjectIds = new Set(parts.subjects);
  const chapterIds = new Set([
    ...(parts.chapters ?? []),
    ...syllabus.chapters
      .filter(({ courseSubjectId }) => subjectIds.has(courseSubjectId))
      .map(({ id }) => id),
  ]);
  const lectureIds = new Set([
    ...(parts.lectures ?? []),
    ...syllabus.lectures.filter(({ chapterId }) => chapterIds.has(chapterId)).map(({ id }) => id),
  ]);

  // From the inside out: the database refuses a live lecture in a removed chapter.
  const removed = { removedAt: sql`now()`, position: null };
  await tx.update(lectures).set(removed).where(inArray(lectures.id, [...lectureIds]));
  await tx.update(chapters).set(removed).where(inArray(chapters.id, [...chapterIds]));
  await tx.update(courseSubjects).set(removed).where(inArray(courseSubjects.id, [...subjectIds]));
  return { chapters: chapterIds.size, lectures: lectureIds.size };
}

type Video = { video: string; durationSeconds: number | null };

export async function addVideos(tx: Transaction, items: { lectureId: string; parts: Video[] }[]) {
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

export async function addTopics(
  tx: Transaction,
  items: { lectureId: string; topics: LocalizedText[] }[],
) {
  const rows = items.flatMap(({ lectureId, topics }) =>
    topics.map((text, position) => ({ lectureId, position, text })),
  );
  if (rows.length > 0) await tx.insert(lectureTopics).values(rows);
}
