"use server";

import { saveMockLectureProgress } from "./save-lecture-progress";

/** লেকচার শেষ (শেষ পর্যন্ত পৌঁছালে)। Server action cookie বদলালে page নিজে নতুন হয়: ✓, অগ্রগতি, পরের লেকচারের তালা */
export async function mockCompleteLecture(courseSlug: string, lectureId: string): Promise<boolean> {
  return saveMockLectureProgress(courseSlug, lectureId, "done");
}
