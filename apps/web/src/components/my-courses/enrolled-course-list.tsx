import Image from "next/image";
import Link from "next/link";
import { CalendarCheckIcon, ClockIcon, LockIcon } from "lucide-react";
import { ProgressBar } from "@/components/common/progress-bar";
import { cn } from "@/lib/utils";
import { cardHover } from "@/components/common/card";
import { EmptyNote } from "@/components/common/empty-state";

export type EnrolledCourseCard = {
  slug: string;
  name: string;
  /** নামের আগে ছোট tag: "ফ্রি" / "লাইভ" / "রেকর্ডেড" (D-199); লাইভ pink ভরা; জানা না থাকলে null */
  kind: { label: string; live: boolean } | null;
  imageUrl: string;
  /** null = হিসাব রাখা হয় না */
  progress: { percent: number; text: string } | null;
  /** কোর্সের ভেতরের page (D-09) — ছবি/নাম আর প্রধান button */
  href: string;
} & (
  | { status: "active"; detailsHref: string }
  /** পুরোনো: "শেষ হয়েছে জুন ২০২৬" (তারিখ না থাকলে null); দেখা না গেলে তালা আর ধূসর button (MC-B05) */
  | { status: "old"; endedText: string | null; canWatch: boolean }
);

type Labels = {
  progress: string;
  /** ০%-এ */
  start: string;
  /** একটু দেখা হলে */
  continue: string;
  details: string;
  watchLectures: string;
  watchExpired: string;
  empty: string;
};

// Student-এর কোর্সের card (MC-B02, MC-B03, MC-B05, MC-B09): ব্যানার, নাম, অগ্রগতি ও %, button; মোটা border ও ছায়া,
// যাতে "আরো কোর্স"-এর চেয়ে বেশি চোখে পড়ে। তিন রূপ (একই HTML, শুধু CSS):
// - Mobile: ১৪২px চওড়া খাড়া card, পাশে scroll (তৃতীয়টার অংশ দেখা যায়);
// - Tablet ও ছোট desktop (১২৮০px-এর নিচে): এক সারিতে ২টা খাড়া card;
// - বড় desktop: এক সারিতে ২টা চওড়া-চ্যাপ্টা card, বামে বড় ব্যানার (wireframe 01/02)।
// চলমান: "দেখা শুরু করো" (০%) বা "তোমার সর্বশেষ দেখা লেকচার" (গাঢ়, D-235) + "বিস্তারিত দেখো" (border); পুরোনো: "লেকচার দেখো" বা "দেখার সময় শেষ"।
export function EnrolledCourseList({ courses, labels }: { courses: EnrolledCourseCard[]; labels: Labels }) {
  if (courses.length === 0) {
    // একটা tab খালি হলে ছোট লেখা (MC-B06)
    return <EmptyNote>{labels.empty}</EmptyNote>;
  }

  return (
    <ul className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 pt-1.5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:p-0">
      {courses.map((course) => (
        <li key={course.slug} className="w-[142px] shrink-0 snap-start md:w-auto">
          <article
            className={cn(
              "flex h-full flex-col gap-2 rounded-[10px] border-[1.5px] border-primary/45 bg-card p-2 shadow-[0_4px_14px_rgb(0_0_0/0.10)]",
              cardHover,
              "md:gap-3 md:p-3 xl:flex-row xl:items-center xl:gap-[18px] xl:p-3.5",
              "dark:shadow-[0_4px_14px_rgb(0_0_0/0.45)]"
            )}
          >
            <Link
              href={course.href}
              tabIndex={-1}
              aria-hidden="true"
              className="relative block aspect-video shrink-0 overflow-hidden rounded-lg bg-muted xl:w-[180px] min-[1400px]:w-[220px]"
            >
              <Image
                src={course.imageUrl}
                alt=""
                fill
                sizes="(min-width: 1400px) 220px, (min-width: 1280px) 180px, (min-width: 768px) 45vw, 142px"
                className="object-cover"
              />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-2 md:gap-2.5">
              {/* নাম বামে, ধরনের tag একই সারিতে card-এর একদম ডানে (developer, D-200) */}
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 text-sm leading-snug font-bold md:text-[17px] xl:text-[19px]">
                  <Link href={course.href} className="hover:text-primary">
                    {course.name}
                  </Link>
                </h3>
                {course.kind && <span
                  className={cn(
                    "mt-px shrink-0 rounded px-1.5 py-px text-[11px] leading-snug font-semibold md:mt-0.5 md:text-xs",
                    course.kind.live ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                  )}
                >
                  {course.kind.live && <span aria-hidden="true">● </span>}
                  {course.kind.label}
                </span>}
              </div>
              {course.progress && <span className="flex items-center gap-2.5">
                <ProgressBar value={course.progress.percent} label={labels.progress} className="flex-1" />
                <span className="text-sm font-bold whitespace-nowrap">{course.progress.text}</span>
              </span>}
              {course.status === "old" && course.endedText && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground md:gap-2 md:text-sm">
                  <CalendarCheckIcon aria-hidden="true" className="size-4 shrink-0" />
                  {course.endedText}
                </span>
              )}
              {/* Mobile-এ button card-এর নিচে বসাতে ফাঁকা জায়গা */}
              <span className="flex-1 md:hidden" />
              {course.status === "active" ? (
                <span className="flex flex-col gap-1.5 md:grid md:max-w-[400px] md:grid-cols-2 md:gap-2.5">
                  <Link href={course.href} className={cn(buttonClass, "bg-primary text-primary-foreground hover:bg-primary/90")}>
                    {!course.progress ? labels.watchLectures : course.progress.percent > 0 ? labels.continue : labels.start}
                  </Link>
                  <Link
                    href={course.detailsHref}
                    className={cn(buttonClass, "border-[1.5px] border-primary bg-background text-primary hover:bg-accent")}
                  >
                    {labels.details}
                  </Link>
                </span>
              ) : course.canWatch ? (
                <Link
                  href={course.href}
                  className={cn(buttonClass, "gap-1.5 border-[1.5px] border-primary bg-background text-primary hover:bg-accent md:max-w-[220px]")}
                >
                  <ClockIcon aria-hidden="true" className="size-4" />
                  {labels.watchLectures}
                </Link>
              ) : (
                <span aria-disabled="true" className={cn(buttonClass, "gap-1.5 bg-muted text-muted-foreground md:max-w-[220px]")}>
                  <LockIcon aria-hidden="true" className="size-4" />
                  {labels.watchExpired}
                </span>
              )}
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}

// লেখা লম্বা ("তোমার সর্বশেষ দেখা লেকচার", D-198) — সরু card-এ দুই লাইনে ভাঙে, তাই নির্দিষ্ট উচ্চতা না, সর্বনিম্ন
const buttonClass =
  "flex min-h-10 w-full items-center justify-center rounded-[10px] px-2 py-1 text-center text-sm leading-tight font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:min-h-[46px] md:text-[15px]";
