"use client";

import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { courseListHref } from "@/lib/course-filters";
import { useGradeFilter } from "./grade-filter-context";

// Home-এর কোর্সসমূহ-এর শিরোনামের পাশের "সব কোর্স দেখুন →" (desktop)।
// এখানে যে শ্রেণি আর সব/ফ্রি/পেইড বাছা, P-02 সেটা নিয়েই খোলে (L-B04, D-67)।
export function ViewAllCoursesLink({ label }: { label: string }) {
  const { selectedGrade, priceFilter } = useGradeFilter();

  return (
    <Link
      href={courseListHref(selectedGrade, priceFilter)}
      className="hidden items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline lg:flex"
    >
      {label}
      <ArrowRightIcon aria-hidden="true" className="size-4" />
    </Link>
  );
}
