"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { lectureSettings } from "@/config/site";
import { getMockAuth } from "./auth";
import {
  MOCK_LECTURE_COMMENTS_COOKIE,
  MOCK_LECTURE_REACTIONS_COOKIE,
  decodeMyComments,
  encodeMyComments,
  parseReactions,
  serializeReactions,
  type LectureReaction,
} from "./lecture-watch-state";
import { mockCookieOptions } from "./mock-session";
import { getMockPageSettings } from "./pages";

// D-10 মন্তব্য, উত্তর আর like/dislike (mock)। Client-এর যাচাই আবার এখানে। Cookie বদলালে page নিজে আবার আসে,
// তাই নতুন মন্তব্য server থেকেই তালিকায় বসে। Mock panel-এর "মন্তব্য যাচ্ছে না" চালু থাকলে "failed"।

export type CommentResult = { status: "sent" | "failed" | "invalid" | "not-allowed" };

const isId = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9-]{1,80}$/.test(value);

export async function mockSendLectureComment(lectureId: string, parentId: string | null, input: string): Promise<CommentResult> {
  if (!lectureSettings.showComments || (await getMockAuth()).status !== "student") return { status: "not-allowed" };
  if (parentId !== null && !lectureSettings.allowReplies) return { status: "not-allowed" };
  const text = typeof input === "string" ? input.trim() : "";
  if (!isId(lectureId) || (parentId !== null && !isId(parentId))) return { status: "invalid" };
  if (text === "" || [...text].length > lectureSettings.commentMaxLength) return { status: "invalid" };
  if ((await getMockPageSettings()).commentFail) return { status: "failed" };
  const store = await cookies();
  const mine = decodeMyComments(store.get(MOCK_LECTURE_COMMENTS_COOKIE)?.value);
  store.set(
    MOCK_LECTURE_COMMENTS_COOKIE,
    encodeMyComments([...mine, { id: randomUUID(), lectureId, parentId, text, postedAt: new Date().toISOString() }]),
    mockCookieOptions
  );
  return { status: "sent" };
}

/** null = তুলে নেওয়া */
export async function mockReactToLecture(lectureId: string, reaction: LectureReaction | null): Promise<void> {
  if (!lectureSettings.showReactions || (await getMockAuth()).status !== "student" || !isId(lectureId)) return;
  const store = await cookies();
  const reactions = parseReactions(store.get(MOCK_LECTURE_REACTIONS_COOKIE)?.value);
  if (reaction === "like" || reaction === "dislike") reactions.set(lectureId, reaction);
  else reactions.delete(lectureId);
  store.set(MOCK_LECTURE_REACTIONS_COOKIE, serializeReactions(reactions), mockCookieOptions);
}
