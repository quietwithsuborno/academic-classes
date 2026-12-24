"use server";

import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { type CourseQuery, loadStaffCourses } from "@/lib/api/staff";
import { localize } from "@/lib/localized";
import { buildCourseRows, type CourseRow } from "./course-rows";

/** G-22 "আরও দেখুন"। কে কী দেখতে পারেন আর query ঠিক কি না, দুটোই API দেখে। না পারলে null। */
export async function loadMoreCourses(query: CourseQuery, after: string): Promise<{ rows: CourseRow[]; more: boolean } | null> {
  const answer = await loadStaffCourses({ ...query, after });
  if (!answer) return null;
  const locale = await getLocale();
  return { rows: await buildCourseRows(answer.courses, isLocale(locale) ? locale : defaultLocale), more: answer.more };
}

/** "আগের কোর্স থেকে কপি"-র তালিকা: বাতিল বাদে নতুন ৬০টা, filter যা-ই থাকুক */
export async function copyChoices(): Promise<{ value: string; label: string }[]> {
  const answer = await loadStaffCourses({});
  const locale = await getLocale();
  return (answer?.courses ?? []).map(({ id, title }) => ({
    value: id,
    label: localize(title, isLocale(locale) ? locale : defaultLocale),
  }));
}
