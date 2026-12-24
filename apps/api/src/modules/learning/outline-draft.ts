import { type OutlineDraft, weekDays } from "@academic-classes/contracts/learning";
import { classDates } from "./class-dates.js";
import type { courseOutlines } from "./schema.js";
import { type readLectureLists, scheduleOf, type Syllabus } from "./syllabus.js";

// The syllabus as one value, to compare what waits with what is on the site. Nothing here touches
// the database.

type Outline = typeof courseOutlines.$inferSelect;
type ListsOf = Awaited<ReturnType<typeof readLectureLists>>;

export const chaptersOf = ({ subjects }: OutlineDraft) => subjects.flatMap(({ chapters }) => chapters);
export const lecturesOf = (value: OutlineDraft) =>
  chaptersOf(value).flatMap(({ lectures }) => lectures);

/** What is on the site, in the form of a draft. */
export function asDraft(outline: Outline, syllabus: Syllabus, listsOf: ListsOf): OutlineDraft {
  const lecturesIn = Map.groupBy(syllabus.lectures, ({ chapterId }) => chapterId);
  const chaptersIn = Map.groupBy(syllabus.chapters, ({ courseSubjectId }) => courseSubjectId);
  return {
    layout: outline.layout,
    schedule: scheduleOf(outline),
    subjects: syllabus.subjects.map(({ id, subjectId }) => ({
      id,
      subjectId,
      chapters: (chaptersIn.get(id) ?? []).map(({ id, title }) => ({
        id,
        title,
        lectures: (lecturesIn.get(id) ?? []).map((lecture) => {
          const { parts, topics } = listsOf(lecture.id);
          return {
            id: lecture.id,
            title: lecture.title,
            isFree: lecture.isFree,
            opensAt: lecture.opensAtByHand ? (lecture.opensAt?.toISOString() ?? null) : null,
            parts: parts.map(({ videoId, durationSeconds }) => ({ video: videoId, durationSeconds })),
            topics,
          };
        }),
      })),
    })),
  };
}

/** Every time written in the same way, and the days in the order of the week, so equal is equal. */
export function normalized(value: OutlineDraft): OutlineDraft {
  return {
    ...value,
    schedule: value.schedule && {
      ...value.schedule,
      days: weekDays.filter((day) => value.schedule?.days.includes(day)),
    },
    subjects: value.subjects.map((subject) => ({
      ...subject,
      chapters: subject.chapters.map((chapter) => ({
        ...chapter,
        lectures: chapter.lectures.map((lecture) => ({
          ...lecture,
          opensAt: lecture.opensAt && new Date(lecture.opensAt).toISOString(),
        })),
      })),
    })),
  };
}

/** Is everything of the site still in it? Only a lecture may be in another place: chapter to chapter. */
export function keepsEverything(syllabus: Syllabus, next: OutlineDraft): boolean {
  const subjects = new Map(next.subjects.map((subject) => [subject.id, subject]));
  const lectures = new Set(lecturesOf(next).map(({ id }) => id));
  return (
    syllabus.subjects.every(({ id, subjectId }) => subjects.get(id)?.subjectId === subjectId) &&
    syllabus.chapters.every(({ id, courseSubjectId }) =>
      subjects.get(courseSubjectId)?.chapters.some((chapter) => chapter.id === id),
    ) &&
    syllabus.lectures.every(({ id }) => lectures.has(id))
  );
}

/** Did something change that is not for a Teacher: the layout, the subjects or what is free? */
export function needsAdmin(from: OutlineDraft, to: OutlineDraft): boolean {
  const subjects = ({ subjects }: OutlineDraft) =>
    subjects
      .map(({ subjectId }) => subjectId)
      .sort()
      .join();
  const free = new Set(lecturesOf(from).flatMap(({ id, isFree }) => (isFree ? [id] : [])));
  return (
    from.layout !== to.layout ||
    subjects(from) !== subjects(to) ||
    // A new lecture is a paid one.
    lecturesOf(to).some(({ id, isFree }) => isFree !== free.has(id))
  );
}

/** The waiting changes without what was just removed from the site. */
export function withoutRemoved(draft: OutlineDraft, before: Syllabus, after: Syllabus): OutlineDraft {
  const ids = (syllabus: Syllabus) =>
    [...syllabus.subjects, ...syllabus.chapters, ...syllabus.lectures].map(({ id }) => id);
  const left = new Set(ids(after));
  const removed = new Set(ids(before).filter((id) => !left.has(id)));
  const stays = ({ id }: { id: string }) => !removed.has(id);

  const subjects = draft.subjects.filter(stays).map((subject) => ({
    ...subject,
    chapters: subject.chapters
      .filter(stays)
      .map((chapter) => ({ ...chapter, lectures: chapter.lectures.filter(stays) })),
  }));
  const value = { ...draft, subjects };
  // A lecture that was waiting to move into a removed chapter goes back to its own.
  const present = new Set(lecturesOf(value).map(({ id }) => id));
  const waiting = new Map(lecturesOf(draft).map((lecture) => [lecture.id, lecture]));
  for (const { id, chapterId } of after.lectures) {
    const lecture = waiting.get(id);
    if (!lecture || present.has(id)) continue;
    chaptersOf(value)
      .find((chapter) => chapter.id === chapterId)
      ?.lectures.push(lecture);
  }
  return value;
}

/**
 * When each lecture of the draft would open, by its id. One that is open on the site keeps its
 * time, whatever the draft says.
 */
export function draftDates(draft: OutlineDraft, syllabus: Syllabus, now: Date | null) {
  const live = new Map(syllabus.lectures.map((lecture) => [lecture.id, lecture]));
  const lectures = lecturesOf(draft).map(({ id, opensAt }) => {
    const { opensAt: current = null, opensAtByHand = false } = live.get(id) ?? {};
    return now && current && current <= now
      ? { opensAt: current, opensAtByHand }
      : { opensAt: opensAt === null ? null : new Date(opensAt), opensAtByHand: opensAt !== null };
  });
  const dates = classDates(lectures, draft.schedule, now);
  return new Map(
    lecturesOf(draft).map(({ id }, index) => [
      id,
      { opensAt: dates[index] ?? null, opensAtByHand: lectures[index]?.opensAtByHand ?? false },
    ]),
  );
}
