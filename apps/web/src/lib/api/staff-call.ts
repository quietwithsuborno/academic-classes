import type { paths } from "./schema";

// Admin-এর page থেকে API ডাকার ফল এক রকম করে নেওয়া: কাজ হলো, নাকি কেন হলো না।

type ErrorBody = paths["/api/v1/staff/courses"]["get"]["responses"]["default"]["content"]["application/json"]["error"];
export type StaffErrorCode = ErrorBody["code"];

export type Answered<T> =
  | { ok: true; data: T }
  /** `code` null: API পর্যন্ত পৌঁছায়নি (internet নেই), বা উত্তরটা API-র না */
  | { ok: false; reached: boolean; code: StaffErrorCode | null; error: ErrorBody | null };

/** এর বেশি সময় উত্তর না এলে internet নেই ধরা হয় */
export const answerTime = () => AbortSignal.timeout(20_000);

export async function ask<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<Answered<T>> {
  try {
    const { data, error, response } = await request;
    // 204-এ কোনো data নেই
    if (response.ok) return { ok: true, data: data as T };
    const body = (error as { error?: ErrorBody } | undefined)?.error ?? null;
    return { ok: false, reached: true, code: body?.code ?? null, error: body };
  } catch {
    return { ok: false, reached: false, code: null, error: null };
  }
}
