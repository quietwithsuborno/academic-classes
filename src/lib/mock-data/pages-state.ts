// P-13–P-17 আর D-13-এর Mock অবস্থা (Mock panel-এর client অংশও পড়ে, তাই এখানে `next/headers` নেই)।
//   mock_pages = চালু flag, কমা দিয়ে: ই-বুক নেই, ই-বুক খুলছে না, রিফান্ড নীতি প্রকাশ হয়নি, বার্তা পাঠানো যাচ্ছে না,
//   নোটিফিকেশন আনা যায়নি (D-13), খাতা মুছে গেছে, খাতার পাতা আসছে না (D-16),
//   রিভিউ পাঠানো যাচ্ছে না (D-17), লেকচারের মন্তব্য যাচ্ছে না (D-10), প্রশ্নব্যাংকে এ মাসের AI সীমা প্রায় শেষ (Q-06)

export const MOCK_PAGES_COOKIE = "mock_pages";

export const MOCK_PAGE_FLAGS = ["ebooksEmpty", "ebookError", "refundDraft", "contactFail", "notificationsError", "scriptGone", "scriptPageError", "reviewFail", "commentFail", "aiLimitLow"] as const;
export type MockPageFlag = (typeof MOCK_PAGE_FLAGS)[number];
export type MockPageSettings = Record<MockPageFlag, boolean>;

export function isMockPageFlag(value: unknown): value is MockPageFlag {
  return typeof value === "string" && (MOCK_PAGE_FLAGS as readonly string[]).includes(value);
}

export function parseMockPages(value: string | undefined): MockPageSettings {
  const flags = (value ?? "").split(",");
  return Object.fromEntries(MOCK_PAGE_FLAGS.map((flag) => [flag, flags.includes(flag)])) as MockPageSettings;
}

export function serializeMockPages(settings: MockPageSettings): string {
  return MOCK_PAGE_FLAGS.filter((flag) => settings[flag]).join(",");
}
