import type { LocalizedText, Transaction } from "@academic-classes/db";
import {
  chapters,
  courseOutlines,
  courseSubjects,
  lectureParts,
  lectures,
  lectureTopics,
} from "./schema.js";

export type SampleSyllabus = {
  courseId: string;
  qbClassId: string;
  layout: 1 | 2 | 3 | 4;
  subjects: {
    subjectId: string;
    chapters: {
      title: LocalizedText;
      lectures: {
        title: LocalizedText;
        isFree: boolean;
        topics: LocalizedText[];
        parts: { videoId: string; durationSeconds: number }[];
      }[];
    }[];
  }[];
};

const DAY = 24 * 60 * 60 * 1000;
const CLASS_TIME = "19:00:00";
const EVERY_DAY = 127;

/**
 * Adds the syllabus of one course. Layout 3 opens a lecture every day from a week ago, so some
 * lectures are open and some are not.
 */
export async function addSampleSyllabus(tx: Transaction, syllabus: SampleSyllabus) {
  const { courseId, qbClassId, layout } = syllabus;
  const dated = layout === 3;
  const startsOn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
    Date.now() - 7 * DAY,
  );
  const firstClass = Date.parse(`${startsOn}T${CLASS_TIME}+06:00`);

  await tx.insert(courseOutlines).values({
    courseId,
    qbClassId,
    layout,
    ...(dated && {
      scheduleStartsOn: startsOn,
      scheduleTime: CLASS_TIME,
      scheduleDays: EVERY_DAY,
    }),
  });

  let lectureNumber = 0;
  for (const [position, subject] of syllabus.subjects.entries()) {
    const courseSubject = await addOne(
      tx
        .insert(courseSubjects)
        .values({ courseId, qbClassId, subjectId: subject.subjectId, position })
        .returning({ id: courseSubjects.id }),
    );
    for (const [chapterPosition, item] of subject.chapters.entries()) {
      const chapter = await addOne(
        tx
          .insert(chapters)
          .values({ courseSubjectId: courseSubject, title: item.title, position: chapterPosition })
          .returning({ id: chapters.id }),
      );
      for (const [lecturePosition, { topics, parts, ...own }] of item.lectures.entries()) {
        const lectureId = await addOne(
          tx
            .insert(lectures)
            .values({
              ...own,
              chapterId: chapter,
              position: lecturePosition,
              opensAt: dated ? new Date(firstClass + lectureNumber * DAY) : null,
            })
            .returning({ id: lectures.id }),
        );
        lectureNumber += 1;
        // Drizzle refuses an empty list.
        if (topics.length > 0)
          await tx
            .insert(lectureTopics)
            .values(topics.map((text, order) => ({ lectureId, position: order, text })));
        if (parts.length > 0)
          await tx.insert(lectureParts).values(
            parts.map(({ videoId, durationSeconds }, order) => ({
              lectureId,
              position: order,
              provider: "youtube" as const,
              videoRef: videoId,
              durationSeconds,
            })),
          );
      }
    }
  }
}

async function addOne(insert: PromiseLike<{ id: string }[]>) {
  const [row] = await insert;
  if (!row) throw new Error("The row was not saved");
  return row.id;
}
