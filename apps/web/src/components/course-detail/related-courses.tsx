import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { CourseCard, type CourseCardData } from "@/components/course/course-card";

export type RelatedCoursesLabels = {
  title: string;
  /** Desktop-এ "সব কোর্স দেখুন", mobile-এ ছোট "সব দেখুন" (wireframe) */
  viewAll: string;
  viewAllShort: string;
  details: string;
};

// "এই শ্রেণির আরো কোর্স" (P-03 spec 3.3; wireframe desktop 01, mobile 05; P3-6)।
// পুরো চওড়ায় ধূসর পটভূমি, tab-এর অংশের নিচে। Desktop-এ ৪ কলামের grid; mobile/tablet-এ card
// পাশাপাশি এক সারিতে, পাশে টেনে দেখা (CSS scroll-snap, JavaScript নেই — D-39, D-42-এর মতো)।
// Card হুবহু home/P-02-এর `CourseCard` (D-64)। "সব দেখুন" → P-02, এই শ্রেণি বাছাই করা অবস্থায়।
// Server component: কোনো click/state নেই।
export function RelatedCourses({
  courses,
  viewAllHref,
  labels,
}: {
  courses: CourseCardData[];
  viewAllHref: string;
  labels: RelatedCoursesLabels;
}) {
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="related-courses-heading" className="bg-muted">
      <div className="mx-auto max-w-page py-6 lg:px-6 lg:pt-12 lg:pb-14">
        <div className="mb-3 flex items-baseline justify-between gap-3 px-4 lg:mb-[18px] lg:px-0">
          <h2 id="related-courses-heading" className="text-[22px] font-bold lg:text-[28px]">
            {labels.title}
          </h2>
          <Link
            href={viewAllHref}
            className="group inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold whitespace-nowrap text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:text-base"
          >
            <span className="lg:hidden">{labels.viewAllShort}</span>
            <span className="hidden lg:inline">{labels.viewAll}</span>
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
            />
          </Link>
        </div>

        {/* Mobile/tablet: পাশে scroll-এর সারি; card-এর ছায়া/ভেসে ওঠা যেন কেটে না যায় তাই উপরে-নিচে padding।
            Desktop: ৪ কলাম (item সংখ্যা জানা, তাই auto-fit না — D-59)। */}
        <ul className="flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:thin] lg:grid lg:snap-none lg:grid-cols-4 lg:gap-[22px] lg:overflow-visible lg:p-0">
          {courses.map((course) => (
            <li key={course.id} className="flex w-[290px] shrink-0 snap-start lg:w-auto">
              <CourseCard
                course={course}
                detailsLabel={labels.details}
                imageSizes="(min-width: 1536px) 330px, (min-width: 1024px) 280px, 290px"
                className="w-full"
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
