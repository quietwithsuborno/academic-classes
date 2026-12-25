import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { MentorSubject } from "@/lib/api/staff-types";
import { cleaned, textOf, tooLong, type Words } from "@/lib/course-editor/text";
import { slugFrom } from "@/lib/slug";

// মেন্টরের বিষয় (G-24)। এগুলোর খসড়া নেই: মেন্টর না থাকলে সাইটে কেউ দেখে না, তাই সাথে সাথে বসে।

const NAME_MAX = 60;
export type SubjectProblem = "missing" | "tooLong" | "inUse" | "offline" | "loggedOut" | "failed";
export type SubjectsResult = { ok: true; subjects: MentorSubject[] } | { ok: false; problem: SubjectProblem };

function resultOf(answer: Answered<{ subjects: MentorSubject[] }>): SubjectsResult {
  if (answer.ok) return { ok: true, subjects: answer.data.subjects };
  if (!answer.reached) return { ok: false, problem: "offline" };
  if (answer.code === "IN_USE") return { ok: false, problem: "inUse" };
  return { ok: false, problem: answer.code === "UNAUTHENTICATED" || answer.code === "SESSION_REVOKED" ? "loggedOut" : "failed" };
}

/** পরের কিওয়ার্ড: "physics", তারপর "physics-2"… */
export const slugTry = (name: string, attempt: number) => {
  const slug = slugFrom(name).slice(0, 70).replace(/-+$/, "") || "subject";
  return attempt === 1 ? slug : `${slug}-${attempt}`;
};

/** একই নামে আগে থেকে থাকলে সেটাই। কিওয়ার্ড নিজে তৈরি, কারো কাছে থাকলে পরেরটা। */
export async function addSubject(subjects: MentorSubject[], name: Words): Promise<SubjectsResult & { id?: string }> {
  if (!name.bn.trim()) return { ok: false, problem: "missing" };
  if (tooLong(name, NAME_MAX)) return { ok: false, problem: "tooLong" };
  const same = subjects.find((subject) => cleaned(subject.name.bn) === cleaned(name.bn));
  if (same) return { ok: true, subjects, id: same.id };
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const slug = slugTry(name.bn, attempt);
    if (subjects.some((subject) => subject.slug === slug)) continue;
    const answer = await ask(api.POST("/api/v1/staff/mentor-subjects", { body: { slug, name: textOf(name) }, signal: answerTime() }));
    if (!answer.ok && answer.code === "SLUG_TAKEN") continue;
    const result = resultOf(answer);
    return result.ok ? { ...result, id: result.subjects.find((subject) => subject.slug === slug)?.id } : result;
  }
  return { ok: false, problem: "failed" };
}

export const orderSubjects = async (ids: string[]) =>
  resultOf(await ask(api.PUT("/api/v1/staff/mentor-subjects/order", { body: { ids }, signal: answerTime() })));

export const removeSubject = async (id: string) =>
  resultOf(await ask(api.DELETE("/api/v1/staff/mentor-subjects/{id}", { params: { path: { id } }, signal: answerTime() })));
