"use client";

import { createContext, use, useState, type ReactNode } from "react";
import type { PriceFilter } from "@/lib/course-filters";

// শ্রেণি card আর কোর্সসমূহ section-এর মধ্যে "কোন শ্রেণি বাছা হয়েছে" ভাগাভাগি করার জায়গা (D-29)।
// শ্রেণি card এখানে লেখে, কোর্সসমূহ এখান থেকে পড়ে filter করে।
// সব/ফ্রি/পেইড-ও এখানে (D-67): "সব কোর্স দেখুন" link (section-এর শিরোনামের পাশে) দুটো
// বাছাই নিয়েই P-02-তে যায় (L-B04), তাই দুটোই এক জায়গায় থাকতে হয়।

type GradeFilter = {
  /** বাছা শ্রেণির slug (যেমন "ssc"); কিছু বাছা না থাকলে null = সব শ্রেণি */
  selectedGrade: string | null;
  setSelectedGrade: (slug: string | null) => void;
  /** সব / ফ্রি / পেইড */
  priceFilter: PriceFilter;
  setPriceFilter: (price: PriceFilter) => void;
};

const GradeFilterContext = createContext<GradeFilter | null>(null);

export function GradeFilterProvider({ children }: { children: ReactNode }) {
  const [selectedGrade, setSelectedGrade] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>("all");

  return (
    <GradeFilterContext
      value={{ selectedGrade, setSelectedGrade, priceFilter, setPriceFilter }}
    >
      {children}
    </GradeFilterContext>
  );
}

export function useGradeFilter(): GradeFilter {
  const context = use(GradeFilterContext);
  if (!context) {
    throw new Error("useGradeFilter-কে GradeFilterProvider-এর ভেতরে ব্যবহার করতে হবে");
  }
  return context;
}
