// D-10 লেকচারের মন্তব্য আর like/dislike-এর mock cookie। `next/headers` ছাড়া, যাতে mock-session আর action দুই জায়গায় চলে।
//   mock_lecture_comments  = নিজের মন্তব্য/উত্তর, সব লেকচার মিলে, base64url JSON (নতুনটা শেষে)
//   mock_lecture_reactions = "লেকচার:l" / "লেকচার:d", কমা দিয়ে

export const MOCK_LECTURE_COOKIE_PREFIX = "mock_lecture_";
export const MOCK_LECTURE_COMMENTS_COOKIE = `${MOCK_LECTURE_COOKIE_PREFIX}comments`;
export const MOCK_LECTURE_REACTIONS_COOKIE = `${MOCK_LECTURE_COOKIE_PREFIX}reactions`;

export type LectureReaction = "like" | "dislike";

export type MyLectureComment = {
  id: string;
  lectureId: string;
  /** উত্তর হলে কোন মন্তব্যের */
  parentId: string | null;
  text: string;
  postedAt: string;
};

/** Cookie ৪KB-র বেশি ধরে না; জায়গা না থাকলে mock-এ সবচেয়ে পুরোনো নিজের মন্তব্য বাদ পড়ে */
const MAX_COOKIE_LENGTH = 3800;

export function encodeMyComments(comments: MyLectureComment[]): string {
  let kept = comments;
  for (;;) {
    const value = Buffer.from(JSON.stringify(kept), "utf8").toString("base64url");
    if (value.length <= MAX_COOKIE_LENGTH || kept.length <= 1) return value;
    kept = kept.slice(1);
  }
}

export function decodeMyComments(value: string | undefined): MyLectureComment[] {
  if (!value) return [];
  try {
    const data: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    return Array.isArray(data) ? (data as MyLectureComment[]).filter((item) => typeof item?.text === "string") : [];
  } catch {
    return [];
  }
}

export function parseReactions(value: string | undefined): Map<string, LectureReaction> {
  const entries = (value ?? "").split(",").flatMap((part): [string, LectureReaction][] => {
    const [id, mark] = part.split(":");
    return id && (mark === "l" || mark === "d") ? [[id, mark === "l" ? "like" : "dislike"]] : [];
  });
  return new Map(entries);
}

export function serializeReactions(reactions: Map<string, LectureReaction>): string {
  return [...reactions].map(([id, reaction]) => `${id}:${reaction === "like" ? "l" : "d"}`).join(",");
}
