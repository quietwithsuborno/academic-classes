"use client";

import type { MouseEvent } from "react";
import Image from "next/image";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGradeFilter } from "./grade-filter-context";
import { ClayPicture, type ClayPictureName } from "@/components/common/clay-picture";
import { cardHover } from "@/components/common/card";

// একটা শ্রেণির card (wireframe 01, 02)।
// এটা "#courses"-এর link। Click-এ বাছা শ্রেণি context-এ জমা হয় (D-29), আর
// JavaScript নিজে মসৃণভাবে কোর্সসমূহ-এ নামায় (D-34)। JavaScript না চললে সাধারণ link-এর মতো লাফ দেয়।
/** Card-এর জন্য দরকারি অংশ, নাম/বর্ণনা আগেই চালু ভাষায় বাছা (D-30) */
export type GradeCardData = {
  slug: string;
  name: string;
  /** Admin বন্ধ রাখলে null */
  description: string | null;
  iconUrl: string | null;
};

export const gradeCardFrame =
  "group flex min-h-[140px] flex-col gap-2 clay-tint border-[3px] border-transparent p-4 text-card-foreground lg:min-h-[140px] lg:flex-row lg:items-center lg:gap-5 lg:py-[18px] lg:pr-7 lg:pl-[18px]";

/** শ্রেণি card-এর নরম রং, ক্রম ধরে (admin-এর নমুনাতেও এটাই) */
const tints = ["bg-tint-yellow", "bg-tint-violet", "bg-tint-blue", "bg-tint-mint"];
/** Admin ছবি না দিলে এগুলো, ক্রম ধরে */
const pictures: ClayPictureName[] = ["books", "flask", "atom", "calc"];
export const gradeTint = (index: number) => tints[index % tints.length];

export function GradeCard({ grade, index }: { grade: GradeCardData; index: number }) {
  const { selectedGrade, setSelectedGrade } = useGradeFilter();
  const isSelected = selectedGrade === grade.slug;

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    // Ctrl/⌘/Shift-click (নতুন tab ইত্যাদি) browser-এর নিজের মতো চলুক
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();

    setSelectedGrade(grade.slug);

    const heading = document.getElementById("courses");
    if (!heading) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // scroll-mt-24 মেনে শিরোনাম sticky header-এর নিচে থামে
    heading.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    // Keyboard/screen reader user-ও যেন নতুন জায়গায় পৌঁছায়; focus-এর জন্য আবার scroll না
    heading.focus({ preventScroll: true });
  }

  return (
    <a
      href="#courses"
      onClick={handleClick}
      className={cn(
        gradeCardFrame,
        cardHover,
        "transition-[translate,border-color,background-color,box-shadow]",
        "focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        "motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        gradeTint(index),
        isSelected && "border-primary"
      )}
    >
      <GradeCardFace grade={grade} index={index} />
    </a>
  );
}

/** Card-এর ভেতরটা; admin-এর "সাইটে যেমন দেখাবে"-ও (G-08) এটাই, শুধু চাপা যায় না */
export function GradeCardFace({ grade, index = 0 }: { grade: Omit<GradeCardData, "slug">; index?: number }) {
  return (
    <>
      <span
        aria-hidden="true"
        className="grid size-[84px] shrink-0 place-items-center overflow-hidden rounded-[22px] lg:size-28"
      >
        {grade.iconUrl ? (
          <Image src={grade.iconUrl} alt="" width={112} height={112} className="size-full object-cover" />
        ) : (
          <ClayPicture name={pictures[index % pictures.length]} className="size-full" />
        )}
      </span>

      {/* Mobile: নাম, তার নিচে বর্ণনা + ›; Desktop: নাম ও বর্ণনা মাঝে, › একদম ডানে */}
      <span className="flex flex-1 flex-col gap-2.5 lg:gap-0.5">
        <span className="font-heading text-[25px] leading-tight font-bold lg:text-[32px]">{grade.name}</span>
        <span className="flex items-center justify-between gap-1.5 text-sm lg:text-base">
          {grade.description}
          <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0 text-secondary-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none lg:hidden" />
        </span>
      </span>
      <ChevronRightIcon aria-hidden="true" className="hidden size-[26px] shrink-0 text-secondary-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none lg:block" />
    </>
  );
}
