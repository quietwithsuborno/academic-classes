"use server";

import { loadHistory, requireSuperAdmin } from "@/lib/api/staff";
import type { HistoryQuery } from "@/lib/api/staff-types";
import { buildHistoryRows, type HistoryRow } from "./history-rows";

/** ইতিহাসের এক ভাগ। Query ঠিক কি না আর কে দেখতে পারেন, দুটোই API দেখে। না পারলে null। */
export async function historyPart(query: HistoryQuery): Promise<{ rows: HistoryRow[]; more: boolean } | null> {
  const { id } = await requireSuperAdmin();
  const part = await loadHistory(query);
  return part && { rows: await buildHistoryRows(part, id, query?.userId), more: part.more };
}
