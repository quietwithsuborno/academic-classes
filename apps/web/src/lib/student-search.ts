import type { StudentQuery } from "./api/staff-types";

/** G-31-এর খোঁজ (SU-B07)। `after` ঠিকানায় থাকে না, "আরও দেখুন" সেটা নিজে দেয়। */
export type StudentFilter = { search?: string; onlyClosed: boolean };

export function readStudentFilter(params: Record<string, string | string[] | undefined>): StudentFilter {
  const { search, show } = params;
  const words = typeof search === "string" ? search.trim().slice(0, 100) : "";
  // API এক অক্ষরে খোঁজে না
  return { search: words.length > 1 ? words : undefined, onlyClosed: show === "closed" };
}

/** `?…`, শুধু যা বাছা হয়েছে; কিছু না হলে "" */
export function studentFilterParams({ search, onlyClosed }: StudentFilter): string {
  const params = new URLSearchParams();
  if (onlyClosed) params.set("show", "closed");
  if (search) params.set("search", search);
  return params.size > 0 ? `?${params}` : "";
}

export const studentQuery = ({ search, onlyClosed }: StudentFilter): StudentQuery => ({
  search,
  status: onlyClosed ? "suspended" : undefined,
});
