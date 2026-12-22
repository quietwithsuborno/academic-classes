import type { getTranslations } from "next-intl/server";

export type LectureT = Awaited<ReturnType<typeof getTranslations<"Lecture">>>;
