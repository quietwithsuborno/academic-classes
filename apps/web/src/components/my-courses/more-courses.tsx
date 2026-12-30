import Image from "next/image";
import Link from "next/link";
import { cardHover } from "@/components/common/card";
import { cn } from "@/lib/utils";

export type MoreCourseItem = { slug: string; href: string; name: string; imageUrl: string; priceText: string };

// "এই শ্রেণির আরো কোর্স" (MC-B08): student-এর কোর্সের নিচে, পাতলা দাগের পরে, হালকা ও ছোট — ধূসর ছোট শিরোনাম,
// সরু card (ছোট ছবি, নাম এক লাইনে, "[দাম] · দেখুন →"), রঙিন পটভূমি বা গাঢ় button নেই, যাতে বিজ্ঞাপন না লাগে।
// Desktop-এ ৪টা এক সারিতে (tablet-এ ২টা), mobile-এ পাশে scroll। চাপলে course details (P-03)।
export function MoreCourses({
  title,
  courses,
  viewLabel,
  seeAll,
}: {
  title: string;
  courses: MoreCourseItem[];
  viewLabel: string;
  seeAll: { href: string; label: string; shortLabel: string };
}) {
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="more-courses-title" className="mt-3.5 border-t pt-3.5 md:mt-4 md:pt-4">
      <div className="mb-2 flex items-baseline justify-between gap-3 md:mb-2.5">
        <h2 id="more-courses-title" className="text-[15px] font-semibold text-muted-foreground md:text-base">
          {title}
        </h2>
        <Link
          href={seeAll.href}
          className="-my-3 flex min-h-11 items-center text-[13px] whitespace-nowrap text-muted-foreground hover:text-primary hover:underline md:text-sm"
        >
          <span className="md:hidden">{seeAll.shortLabel}</span>
          <span className="hidden md:inline">{seeAll.label}</span>
          <span aria-hidden="true">&nbsp;→</span>
        </Link>
      </div>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:gap-3 md:overflow-visible md:p-0 lg:grid-cols-4">
        {courses.map((course) => (
          <li key={course.slug} className="w-[230px] shrink-0 snap-start md:w-auto md:min-w-0">
            <Link
              href={course.href}
              className={cn(
                "flex items-center gap-2.5 clay border bg-card p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                cardHover
              )}
            >
              <span className="relative aspect-video w-[72px] shrink-0 overflow-hidden rounded-md bg-muted">
                <Image src={course.imageUrl} alt="" fill sizes="72px" className="object-cover" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold">{course.name}</span>
                <span className="text-[13px] text-muted-foreground">
                  {course.priceText} · {viewLabel} <span aria-hidden="true">→</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
