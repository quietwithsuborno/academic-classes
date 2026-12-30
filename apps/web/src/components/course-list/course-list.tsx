"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { CheckIcon, Share2Icon } from "lucide-react";
import { CourseCard, type CourseCardData } from "@/components/course/course-card";
import {
  courseListHref,
  matchesCourseFilters,
  parseGradeFilter,
  parsePriceFilter,
  PRICE_FILTERS,
  type PriceFilter,
} from "@/lib/course-filters";
import { cn } from "@/lib/utils";
import { outlineButton, outlineButtonLg } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";

type Labels = {
  gradeGroup: string;
  allGrades: string;
  priceGroup: string;
  tabs: Record<PriceFilter, string>;
  details: string;
  empty: string;
  reset: string;
  loadMore: string;
  share: string;
  copied: string;
  /** count অনুযায়ী "৮টি কোর্স", server-এ আগেই তৈরি (০ থেকে মোট কোর্স পর্যন্ত) */
  count: string[];
};

type Props = {
  courses: CourseCardData[];
  /** শ্রেণির chip: Admin-এর তালিকার ক্রমে (L-B10) */
  grades: { slug: string; name: string }[];
  /** প্রথমে কয়টা, "আরো" চাপলে আরো কয়টা (L-B05) */
  pageSize: number;
  /** এই দুটো Admin বন্ধ রাখতে পারেন (G-25) */
  showCount: boolean;
  showShare: boolean;
  labels: Labels;
};

// P-02-এর filter আর course-এর তালিকা (client)।
// - বাছাই URL-এ থাকে (?grade=ssc&price=free, L-B04, D-67): URL-ই "সত্যের উৎস"; chip/tab চাপলে
//   history.replaceState দিয়ে URL বদলায়, useSearchParams সেটা দেখে তালিকা বদলায়।
//   Server থেকে page আবার আনা হয় না, তাই বদল সাথে সাথে।
// - প্রথমে pageSize-টা, "আরো কোর্স দেখাও" চাপলে আরো pageSize-টা (L-B05)।
// - শেয়ার: এই বাছাইসহ link (D-68)।
export function CourseList({ courses, grades, pageSize, showCount, showShare, labels }: Props) {
  const searchParams = useSearchParams();
  const grade = parseGradeFilter(
    searchParams.get("grade"),
    grades.map((option) => option.slug)
  );
  const price = parsePriceFilter(searchParams.get("price"));
  const filterKey = `${grade ?? "all"}-${price}`;

  // কয়টা দেখাচ্ছে: filter বদলালে আবার pageSize থেকে শুরু। Effect ছাড়া করার জন্য
  // কোন filter-এর জন্য সংখ্যাটা জমা, সেটাও সাথে রাখা হয়; filter মিললে তবেই সেই সংখ্যা।
  const [shown, setShown] = useState({ key: filterKey, count: pageSize });
  const visibleCount = shown.key === filterKey ? shown.count : pageSize;

  const filtered = courses.filter((course) => matchesCourseFilters(course, grade, price));
  const visible = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visible.length;

  // "আরো কোর্স দেখাও" (D-70): নতুন card যোগ করে প্রথম নতুন card পর্যন্ত মসৃণভাবে নামা,
  // আর keyboard focus সেই card-এর "বিস্তারিত দেখুন"-এ, যাতে user বোঝে নতুনগুলো কোথা থেকে শুরু।
  const listRef = useRef<HTMLUListElement>(null);
  function loadMore() {
    const firstNewIndex = visibleCount;
    // flushSync: নতুন card এখনই DOM-এ বসিয়ে দেয়, তাই পরের লাইনেই সেটা খুঁজে পাওয়া যায়
    // (effect লাগে না)
    flushSync(() => setShown({ key: filterKey, count: visibleCount + pageSize }));
    const item = listRef.current?.children[firstNewIndex];
    if (!(item instanceof HTMLElement)) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    item.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    item.querySelector("a")?.focus({ preventScroll: true });
  }

  function setFilters(nextGrade: string | null, nextPrice: PriceFilter) {
    // replaceState: back চাপলে প্রতিটা chip-চাপায় না ফিরে আগের page-এ যায়;
    // Next.js এটা useSearchParams-এর সাথে মিলিয়ে নেয়
    window.history.replaceState(null, "", courseListHref(nextGrade, nextPrice));
  }

  const gradeOptions = [{ slug: null, name: labels.allGrades }, ...grades];

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 lg:mb-6 lg:gap-4">
        {/* ---------- শ্রেণির chip (L-B10) ----------
            Mobile: এক লাইনে, জায়গা না ধরলে আঙুলে পাশে সরে; ডান কিনারায় ফিকে ভাব।
            Desktop: বাঁদিকে, জায়গা না ধরলে পরের লাইনে। */}
        <div className="relative -mx-4 lg:mx-0">
          <div
            role="group"
            aria-label={labels.gradeGroup}
            className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden"
          >
            {gradeOptions.map((option) => {
              const isActive = grade === option.slug;
              return (
                <button
                  key={option.slug ?? "all"}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilters(option.slug, price)}
                  className={cn(
                    "h-11 shrink-0 rounded-full border-[1.5px] px-[18px] text-base whitespace-nowrap transition-colors lg:px-5",
                    isActive
                      ? "border-primary bg-primary font-semibold text-primary-foreground"
                      : "border-input bg-card hover:border-primary hover:text-primary"
                  )}
                >
                  {option.name}
                </button>
              );
            })}
          </div>
          {/* "আরো আছে" ইঙ্গিত: ডান কিনারায় পটভূমির রঙে মিলিয়ে যাওয়া (শুধু mobile) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-linear-to-l from-background to-transparent lg:hidden"
          />
        </div>

        {/* ---------- সব / ফ্রি / পেইড, সংখ্যা আর শেয়ার (L-B03) ---------- */}
        <div className="flex items-center justify-between gap-2">
          <div role="group" aria-label={labels.priceGroup} className="flex gap-1.5 sm:gap-2">
            {PRICE_FILTERS.map((key) => {
              const isActive = price === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilters(grade, key)}
                  className={cn(
                    "h-11 rounded-full border px-3.5 text-[15px] transition-colors sm:px-4 lg:px-[18px]",
                    isActive
                      ? "border-primary bg-primary font-semibold text-primary-foreground"
                      : "border-input bg-card hover:border-primary hover:text-primary"
                  )}
                >
                  {labels.tabs[key]}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            {/* চোখে দেখা সংখ্যাই screen reader-কে বদল জানায় (aria-live); চোখে বন্ধ থাকলেও তার জন্য থাকে */}
            <p
              aria-live="polite"
              className={showCount ? "text-sm whitespace-nowrap text-muted-foreground lg:text-[15px]" : "sr-only"}
            >
              {labels.count[Math.min(filtered.length, labels.count.length - 1)]}
            </p>
            {showShare && <ShareButton label={labels.share} copiedLabel={labels.copied} />}
          </div>
        </div>
      </div>

      {filtered.length > 0 ? (
        <>
          {/* filter বদলালে grid নতুন করে বসে, card-গুলো নরমভাবে ভেসে ওঠে (D-35-এর মতো);
              "আরো" চাপলে শুধু নতুন card-গুলো যোগ হয় (key একই থাকে) */}
          <ul
            ref={listRef}
            key={filterKey}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-[22px]"
          >
            {visible.map((course) => (
              <li
                key={course.id}
                // scroll-mt: "আরো"-র পর নামলে card sticky header-এর নিচে ঢাকা পড়ে না
                className="scroll-mt-24 animate-in duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
              >
                <CourseCard course={course} detailsLabel={labels.details} className="h-full" />
              </li>
            ))}
          </ul>
          {hasMore && (
            <div className="mt-6 flex justify-center lg:mt-7">
              <button
                type="button"
                onClick={loadMore}
                className={cn(outlineButtonLg, "w-full px-7 sm:w-auto")}
              >
                {labels.loadMore}
              </button>
            </div>
          )}
        </>
      ) : (
        // কোনো course না মিললে (L-B06)
        <EmptyState
          action={
            <button type="button" onClick={() => setFilters(null, "all")} className={cn(outlineButton, "px-5")}>
              {labels.reset}
            </button>
          }
        >
          {labels.empty}
        </EmptyState>
      )}
    </>
  );
}

// ---------- শেয়ার (D-68) ----------
// Phone/tablet-এ (আঙুলের screen) phone-এর নিজের share তালিকা (WhatsApp, Messenger ...);
// computer-এ link copy হয়, আর button-এর উপরে "লিংক কপি হয়েছে" ভেসে উঠে ২ সেকেন্ডে মিলিয়ে যায়।
function ShareButton({ label, copiedLabel }: { label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function share() {
    const url = window.location.href;
    const isTouch = window.matchMedia("(pointer: coarse)").matches;

    if (isTouch && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: document.title, url });
      } catch {
        // user share তালিকা বন্ধ করলে error আসে; কিছু করার নেই
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return; // copy-র অনুমতি না থাকলে চুপচাপ থামা
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={share}
        aria-label={label}
        title={label}
        className="flex size-11 items-center justify-center rounded-full border border-input bg-card text-foreground transition-colors hover:border-primary hover:text-primary"
      >
        {copied ? (
          <CheckIcon aria-hidden="true" className="size-5 text-primary" />
        ) : (
          <Share2Icon aria-hidden="true" className="size-5" />
        )}
      </button>
      {/* ভেসে ওঠা বার্তা: শুধু opacity আর transform (D-39); screen reader-ও শোনে (role=status) */}
      <span
        role="status"
        className={cn(
          "pointer-events-none absolute right-0 bottom-full mb-2 rounded-full bg-foreground px-2.5 py-1 text-[13px] whitespace-nowrap text-background shadow-md transition-[opacity,translate] duration-200 motion-reduce:transition-none",
          copied ? "translate-y-0 opacity-100" : "translate-y-1 opacity-0"
        )}
      >
        {copied ? copiedLabel : ""}
      </span>
    </div>
  );
}
