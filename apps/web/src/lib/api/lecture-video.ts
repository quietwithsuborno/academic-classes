"use server";

import { getMockLectureVideo } from "@/lib/mock-data/course-details";
import { serverApi, usesApi } from "./session";

export type LectureVideoResult = { status: "ok"; videoIds: string[] } | { status: "login" } | { status: "failed" };

/**
 * ফ্রি লেকচারের ভিডিও, চাপার পরেই আনা হয়: page-এর HTML-এ কোনো ভিডিওর ID থাকে না। কে দেখতে পারে তা API ঠিক করে,
 * `lectureId` browser থেকে আসা বলে এখানে বিশ্বাস করা হয় না।
 */
export async function getLectureVideo(lectureId: string): Promise<LectureVideoResult> {
  if (typeof lectureId !== "string") return { status: "failed" };
  if (!usesApi()) {
    const videoId = getMockLectureVideo(lectureId);
    return videoId ? { status: "ok", videoIds: [videoId] } : { status: "failed" };
  }
  try {
    const { data, response } = await (await serverApi()).GET("/api/v1/lectures/{id}/video", {
      params: { path: { id: lectureId } },
      signal: AbortSignal.timeout(5000),
    });
    if (data) return { status: "ok", videoIds: data.videoIds };
    if (response.status === 401) return { status: "login" };
    console.error("The API did not give the video of a lecture", response.status);
  } catch (error) {
    console.error("The video of a lecture could not be loaded", error);
  }
  return { status: "failed" };
}
