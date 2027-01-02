"use server";

import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { HistoryPart } from "@/components/staff/use-history";
import { loadStudentHistory, loadStudents, requireStudentManager } from "@/lib/api/staff";
import { type StudentFilter, studentQuery } from "@/lib/student-search";
import { buildStudentHistory } from "./student-history-rows";
import { buildStudentRows, type StudentRow } from "./student-rows";

/** G-31 "আরও দেখুন"। কে দেখতে পারেন আর `after` ঠিক কি না, দুটোই API দেখে। না পারলে বা না এলে null। */
export async function moreStudents(filter: StudentFilter, after: string): Promise<{ rows: StudentRow[]; next: string | null } | null> {
  const list = await loadStudents({ ...studentQuery(filter), after });
  if (!list) return null;
  const locale = await getLocale();
  return { rows: await buildStudentRows(list, isLocale(locale) ? locale : defaultLocale), next: list.next };
}

/** একজনের ইতিহাসের এক ভাগ (G-32)। `name` শুধু বাক্যে বসে। না এলে null। */
export async function studentHistoryPart(id: string, name: string, before?: string): Promise<HistoryPart | null> {
  const { id: ownId } = await requireStudentManager();
  const part = await loadStudentHistory(id, before);
  return part && buildStudentHistory(part, name, ownId);
}
