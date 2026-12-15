// "ভুলের খাতা" (D-19) আর "প্রশ্নে ভুল জানাও" (FR-QB-19)-এর mock cookie। `next/headers` ছাড়া, যাতে mock-session আর action
// দুই জায়গায় চলে। Logout-এ মোছে।
//   mock_study_fixed   = খাতা থেকে সরে যাওয়া প্রশ্ন: "<প্রশ্ন>:<কখন, base36>", কমা দিয়ে
//   mock_study_reports = যে প্রশ্নগুলো জানানো হয়েছে, কমা দিয়ে

export const MOCK_STUDY_COOKIE_PREFIX = "mock_study_";
export const MOCK_FIXED_MISTAKES_COOKIE = `${MOCK_STUDY_COOKIE_PREFIX}fixed`;
export const MOCK_REPORTS_COOKIE = `${MOCK_STUDY_COOKIE_PREFIX}reports`;

/** Cookie ৪KB-র বেশি ধরে না; তার আগেই সবচেয়ে পুরোনোগুলো বাদ */
const MAX_ENTRIES = 120;

/** ছোট, স্থির id: একই লেখা = একই id */
export function shortHash(text: string): string {
  let hash = 5381;
  for (const char of text) hash = (hash * 33 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash.toString(36);
}

export function parseFixedMistakes(value: string | undefined): Map<string, number> {
  return new Map(
    (value ?? "").split(",").flatMap((part): [string, number][] => {
      const [id, at] = part.split(":");
      const time = parseInt(at ?? "", 36);
      return id && Number.isFinite(time) ? [[id, time]] : [];
    })
  );
}

export function serializeFixedMistakes(fixed: Map<string, number>): string {
  return [...fixed].slice(-MAX_ENTRIES).map(([id, at]) => `${id}:${at.toString(36)}`).join(",");
}

export function parseReports(value: string | undefined): Set<string> {
  return new Set((value ?? "").split(",").filter(Boolean));
}

export function serializeReports(reports: Set<string>): string {
  return [...reports].slice(-MAX_ENTRIES).join(",");
}
