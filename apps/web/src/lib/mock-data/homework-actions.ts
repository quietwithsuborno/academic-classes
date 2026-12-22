"use server";

import { cookies } from "next/headers";
import { openQuestionConfig } from "@/config/site";
import { isHomeworkFile } from "@/lib/homework-files";
import type { HomeworkFile } from "@/lib/types";
import { MOCK_HOMEWORK_COOKIE_PREFIX, getMockHomework, type MockHomeworkCookie } from "./homework";
import { mockCookieOptions } from "./mock-session";

/** নাম ছোট করা (extension রেখে): cookie ৪KB-র মধ্যে রাখতে, বাংলা নামও */
function shortName(name: string) {
  const dot = name.lastIndexOf(".");
  return Array.from(name.slice(0, dot)).slice(0, 12).join("") + name.slice(dot);
}

/**
 * হোমওয়ার্ক জমা (HW-B04): বাকি হোমওয়ার্ক, সময় আছে, আর file ঠিক হলে true। একবার জমা দিলে বদলানো যায় না (HW-B05)।
 * Backend এলে: file upload, ছবিগুলো মিলিয়ে একটা PDF, `POST /me/homework/:id/submission`।
 */
export async function mockSubmitHomework(id: string, files: HomeworkFile[]): Promise<boolean> {
  const homework = (await getMockHomework()).find((item) => item.id === id);
  if (!homework || homework.submission || Date.parse(homework.dueAt) <= Date.now()) return false;
  if (!Array.isArray(files) || files.length === 0 || files.length > openQuestionConfig.homeworkMaxFiles) return false;
  if (!files.every((file) => isHomeworkFile(file))) return false;
  const value: MockHomeworkCookie = {
    at: new Date().toISOString(),
    files: files.map((file) => [shortName(file.name), file.sizeBytes]),
  };
  (await cookies()).set(MOCK_HOMEWORK_COOKIE_PREFIX + id, JSON.stringify(value), mockCookieOptions);
  return true;
}
