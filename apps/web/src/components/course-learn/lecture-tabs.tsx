import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { routes } from "@/config/site";
import { cn } from "@/lib/utils";

/** "এই বছরের ক্লাস" / "আগের ক্লাস (আর্কাইভ)" (D-243)। URL-এ থাকে (`?view=archive`), তাই link পাঠানো যায় আর back কাজ করে। */
export async function LectureTabs({ slug, subjectId, archive }: { slug: string; subjectId: string; archive: boolean }) {
  const t = await getTranslations("CourseLearn.archive");
  const tabs = [
    { key: "current", href: routes.courseLearn(slug, subjectId), active: !archive },
    { key: "archive", href: routes.courseArchive(slug, subjectId), active: archive },
  ] as const;
  return (
    <nav aria-label={t("tabsLabel")}>
      <ul className="flex gap-1 border-b">
        {tabs.map((tab) => (
          <li key={tab.key} className="flex flex-1 md:flex-none">
            <Link
              href={tab.href}
              scroll={false}
              aria-current={tab.active ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-12 flex-1 items-center justify-center border-b-[3px] px-2 text-center text-[15px] leading-snug transition-colors md:px-[18px] md:text-base",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                tab.active
                  ? "border-primary font-bold text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground"
              )}
            >
              {t(tab.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
