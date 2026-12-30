import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { XIcon } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { getMockCourseSubjects } from "@/lib/mock-data/course-subjects";

export type SubjectFilter = { courseSlug: string; subjectId: string; name: string };

/** URL-এর `?course=&subject=` (D-09-এর "এই বিষয়ের" link, D-198); বিষয়টা সেই কোর্সের না হলে null */
export function readSubjectFilter(
  course: string | string[] | undefined,
  subject: string | string[] | undefined,
  locale: Locale
): SubjectFilter | null {
  const courseSlug = String(course ?? "");
  const found = getMockCourseSubjects(courseSlug).find((item) => item.id === String(subject ?? ""));
  return found ? { courseSlug, subjectId: found.id, name: localize(found.name, locale) } : null;
}

// রুটিন আর রেজাল্টে বিষয় বাছাইয়ের নিজের filter নেই, তাই "বিষয়: গণিত ✕" chip (D-198): ✕ চাপলে একই page, শুধু কোর্স
// বাছাই থাকে। Home-এর বাছাই করা শ্রেণির chip-এর মতো দেখতে।
export async function SubjectFilterChip({ filter, clearHref }: { filter: SubjectFilter; clearHref: string }) {
  const t = await getTranslations("Portal");
  return (
    <Link
      href={clearHref}
      aria-label={t("clearSubject", { subject: filter.name })}
      className="flex h-11 w-fit items-center gap-1.5 rounded-full border border-primary bg-secondary pr-3 pl-4 text-[15px] font-semibold text-secondary-foreground transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {t("subjectOnly", { subject: filter.name })}
      <XIcon aria-hidden="true" className="size-4" />
    </Link>
  );
}
