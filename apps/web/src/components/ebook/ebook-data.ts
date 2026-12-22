import { getTranslations } from "next-intl/server";
import { routes } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockAccount } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { ebookSubjects } from "@/lib/mock-data/ebooks";
import { getMockGrades } from "@/lib/mock-data/grades";
import type { Ebook } from "@/lib/types";
import type { EbookCardData } from "./ebook-list";

/**
 * ই-বুকের card/reader-এর লেখা (server-এ, চালু ভাষায়)। "কোর্সের সাথে" ই-বুক পড়া যায় যদি login করা
 * account-এর enrolled-এ ওই কোর্সগুলোর একটা থাকে (backend এলে server এই যাচাই করবে)।
 */
export async function buildEbookCards(ebooks: Ebook[]): Promise<EbookCardData[]> {
  const locale = await getCurrentLocale();
  const t = await getTranslations("Ebooks");
  const account = await getMockAccount();
  const enrolled = new Set(account?.enrolled ?? []);
  const grades = new Map(getMockGrades().map((grade) => [grade.slug, localize(grade.name, locale)]));
  const subjects = new Map(ebookSubjects.map((subject) => [subject.key, localize(subject.name, locale)]));
  const courses = new Map(getMockCourses().map((course) => [course.slug, course]));

  return ebooks.map((ebook) => {
    const isFree = ebook.access === "free";
    const unlocked = isFree || ebook.courseSlugs.some((slug) => enrolled.has(slug));
    const subjectName = subjects.get(ebook.subjectKey) ?? "";
    return {
      id: ebook.id,
      gradeSlug: ebook.gradeSlug,
      subjectKey: ebook.subjectKey,
      title: localize(ebook.title, locale),
      meta: [grades.get(ebook.gradeSlug), subjectName].filter(Boolean).join(" · "),
      pagesText: t("pages", { count: ebook.pageCount }),
      subjectName,
      readHref: unlocked ? routes.ebookReader(ebook.slug) : null,
      isFree,
      courses: unlocked
        ? []
        : ebook.courseSlugs.flatMap((slug) => {
            const course = courses.get(slug);
            if (!course) return [];
            return [
              {
                slug,
                title: localize(course.title, locale),
                priceText: formatPrice(course.price, locale),
                imageUrl: course.imageUrl,
                href: routes.courseDetail(slug),
              },
            ];
          }),
    };
  });
}

/** Popup/locked অবস্থার লেখা (তালিকা আর reader দুই জায়গায়) */
export async function getEbookLockedLabels() {
  const t = await getTranslations("Ebooks");
  return {
    withCourse: t("withCourse"),
    lockedText: t("lockedText"),
    viewCourse: t("viewCourse"),
    viewCourseLabel: t("viewCourseLabel", { title: "{title}" }),
    alreadyBought: t("alreadyBought"),
    login: t("login"),
    close: t("close"),
  };
}
