"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { MentorCard, type MentorCardData } from "@/components/mentor/mentor-card";
import { routes } from "@/config/site";
import { cn } from "@/lib/utils";

export type MentorListItem = MentorCardData & { subjectSlug: string };

// P-04-এর বিষয়ের button আর card-এর তালিকা (ML-B02–B04; wireframe 01–04)।
// - বাছা বিষয় URL-এ (?subject=physics), P-02-এর মতো: URL-ই সত্যের উৎস, button চাপলে history.replaceState,
//   তাই link share করলে একই তালিকা, back চাপলে প্রতিটা চাপায় না ফিরে আগের page-এ যায় (D-67-এর মতো)।
// - প্রথমে `pageSize` জন, "আরো মেন্টর দেখুন (+N)"-এ বাকি সবাই একসাথে; বিষয় বদলালে আবার প্রথম `pageSize`।
// - অচেনা `?subject=` হলে "সব"।
export function MentorList({
  mentors,
  subjects,
  pageSize,
  labels,
}: {
  mentors: MentorListItem[];
  /** যে বিষয়ে মেন্টর আছেন শুধু সেগুলো, Admin-এর ক্রমে (ML-B03); ফাঁকা হলে বাছাইয়ের সারিই নেই */
  subjects: { slug: string; name: string }[];
  pageSize: number;
  labels: {
    group: string;
    all: string;
    /** বিষয় ধরে উপরের সংখ্যার লেখা ("" = সব): "১২ জন মেন্টর", "পদার্থবিজ্ঞান · ২ জন মেন্টর" */
    counts: Record<string, string>;
    /** লুকানো সংখ্যা ধরে button-এর লেখা: more[3] = "আরো মেন্টর দেখুন (+৩)" */
    more: string[];
  };
}) {
  const searchParams = useSearchParams();
  const requested = searchParams.get("subject") ?? "";
  const subject = subjects.some((item) => item.slug === requested) ? requested : "";
  // কোন বিষয়ে "সবাই দেখানো" চাপা হয়েছে; বিষয় বদলালে নিজে থেকেই আবার শুরুর অবস্থা
  const [expandedFor, setExpandedFor] = useState<string | null>(null);

  const filtered = subject ? mentors.filter((mentor) => mentor.subjectSlug === subject) : mentors;
  const expanded = expandedFor === subject;
  const shown = expanded ? filtered : filtered.slice(0, pageSize);
  const hidden = filtered.length - shown.length;

  const choose = (slug: string) => {
    window.history.replaceState(null, "", slug ? `${routes.mentors}?subject=${slug}` : routes.mentors);
  };

  const chip = (slug: string, name: string) => {
    const active = slug === subject;
    return (
      <button
        key={slug || "all"}
        type="button"
        aria-pressed={active}
        onClick={() => choose(slug)}
        className={cn(
          "flex h-11 shrink-0 items-center rounded-full border-[1.5px] px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          active
            ? "border-primary bg-primary text-primary-foreground"
            : "border-input bg-card hover:border-primary hover:text-primary"
        )}
      >
        {name}
      </button>
    );
  };

  return (
    <>
      <p className="mt-1 text-[15px] text-muted-foreground" aria-live="polite">
        {labels.counts[subject] ?? labels.counts[""]}
      </p>
      {/* Mobile-এ এক সারিতে পাশে টানা (wireframe 02), কিনারা পর্যন্ত */}
      {subjects.length > 0 && (
        <div
          role="group"
          aria-label={labels.group}
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:mt-5 lg:flex-wrap lg:overflow-visible lg:px-0"
        >
          {chip("", labels.all)}
          {subjects.map((item) => chip(item.slug, item.name))}
        </div>
      )}

      <ul className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:mt-5 lg:grid-cols-4 lg:gap-5">
        {shown.map((mentor) => (
          <li key={mentor.id}>
            <MentorCard mentor={mentor} />
          </li>
        ))}
      </ul>

      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setExpandedFor(subject)}
          className="mx-auto mt-5 flex min-h-12 w-full items-center justify-center rounded-[10px] border-[1.5px] border-primary bg-card px-6 text-base font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:w-auto lg:mt-7"
        >
          {labels.more[hidden]}
        </button>
      )}
    </>
  );
}
