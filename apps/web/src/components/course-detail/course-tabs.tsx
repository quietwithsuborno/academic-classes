"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Tab-এর id; URL-এর hash-ও এটাই (যেমন /courses/x#syllabus), শেয়ার করলে সেই tab খোলে (C-B02) */
export type CourseTabId = "details" | "syllabus" | "mentors" | "routine" | "reviews";

export type CourseTab = {
  id: CourseTabId;
  label: string;
  /** Server-এ তৈরি panel-এর ভেতরের অংশ */
  content: ReactNode;
};

// ---------- বাইরের অবস্থা (useSyncExternalStore, D-17) ----------
// URL-এর hash আর "desktop কিনা" — দুটোই browser-এর জিনিস। Server-এ hash জানা যায় না ("")
// আর desktop ধরা হয় না (false), তাই server-এর HTML সবসময় mobile-এর "বিস্তারিত" দিয়ে শুরু;
// desktop-এর পার্থক্য আগে CSS সামলায়, hydration-এর পর JavaScript (D-80)।

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash.slice(1);
const serverHash = () => "";

const DESKTOP_QUERY = "(min-width: 1024px)";
function subscribeDesktop(onChange: () => void) {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const readDesktop = () => window.matchMedia(DESKTOP_QUERY).matches;
const serverDesktop = () => false;

/** Sticky header-এর এখনকার উচ্চতা (mobile ~৬৫px, desktop ~৭৩px) */
function headerHeight() {
  return document.querySelector("header")?.getBoundingClientRect().height ?? 0;
}

/**
 * Tab-এর বার যেন header-এর ঠিক নিচে থাকে, নতুন panel বারের নিচ থেকে শুরু হয়।
 * `onlyIfPast`: শুধু তখন, যখন page বারের জায়গা পেরিয়ে নেমে গেছে (tab বদলের সময় লাফ এড়াতে)।
 */
function alignToTabs(marker: HTMLElement | null, behavior: ScrollBehavior, onlyIfPast: boolean) {
  if (!marker) return;
  const offset = marker.getBoundingClientRect().top - headerHeight();
  if (onlyIfPast && offset >= 0) return;
  window.scrollBy({ top: offset, behavior });
}

// কোর্সের তথ্যের tab (C-B02 mobile ৫টি, C-B20 desktop ৪টি)। একসাথে একটাই panel দেখায়।
// Mobile-এ শুরুতে "বিস্তারিত"; desktop-এ "বিস্তারিত" tab নেই (বর্ণনা নামের নিচে), শুরুতে সিলেবাস।
export function CourseTabs({ tabs, label }: { tabs: CourseTab[]; label: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<Partial<Record<CourseTabId, HTMLButtonElement | null>>>({});

  const hash = useSyncExternalStore(subscribeHash, readHash, serverHash);
  const isDesktop = useSyncExternalStore(subscribeDesktop, readDesktop, serverDesktop);

  // User-এর চাপা tab, যে hash-এর সময় চাপা হয়েছিল সেটাসহ। Hash পরে অন্যভাবে বদলালে
  // (যেমন কেনার card-এর রেটিং চাপলে #reviews) এই বাছাই আর খাটে না, hash-এর tab জেতে।
  const [picked, setPicked] = useState<{ hash: string; id: CourseTabId } | null>(null);

  const ids = tabs.map((tab) => tab.id);
  const hashTab = ids.includes(hash as CourseTabId) ? (hash as CourseTabId) : null;
  let selected: CourseTabId = picked && picked.hash === hash ? picked.id : (hashTab ?? "details");
  if (isDesktop && selected === "details") selected = "syllabus";
  const visibleIds = isDesktop ? ids.filter((id) => id !== "details") : ids;

  function select(id: CourseTabId) {
    if (id === selected) return;
    // URL-এ hash, history-তে নতুন entry না (back চাপলে আগের page-এ যায়, P-02-এর D-67-এর মতো)
    window.history.replaceState(null, "", `#${id}`);
    // বার আটকে থাকা অবস্থায় (নিচে নেমে) tab বদলালে: নতুন panel বারের ঠিক নিচ থেকে, লাফ ছাড়া (C-B02)
    alignToTabs(markerRef.current, "auto", true);
    setPicked({ hash: id, id });
    // Mobile-এ বারের পাশে টানা অংশে tab আধখানা ঢাকা থাকলে সেটা পুরো দেখা যায় এমনভাবে বার সরানো
    const list = listRef.current;
    const tab = tabRefs.current[id];
    if (list && tab) {
      const left = tab.offsetLeft - list.scrollLeft;
      if (left < 0 || left + tab.offsetWidth > list.clientWidth) {
        list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2 });
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = visibleIds.indexOf(selected);
    let next: CourseTabId | undefined;
    if (event.key === "ArrowRight") next = visibleIds[(index + 1) % visibleIds.length];
    else if (event.key === "ArrowLeft") next = visibleIds[(index - 1 + visibleIds.length) % visibleIds.length];
    else if (event.key === "Home") next = visibleIds[0];
    else if (event.key === "End") next = visibleIds[visibleIds.length - 1];
    if (!next) return;
    event.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  }

  // Hash দিয়ে tab খুললে (শেয়ার করা link, বা কেনার card-এর রেটিং) tab-এর বার পর্যন্ত নামা।
  // শুধু scroll করে, state বদলায় না (state আসে hash থেকে), তাই lint-এর আপত্তি নেই।
  // ---------- সরে যাওয়া pink দাগ (D-81) ----------
  // একটাই দাগ, বাছা tab-এর নিচে বসে; tab বদলালে আগেরটা থেকে নতুনটায় সরে যায়।
  // শুধু transform (সরা + চওড়া বোঝাতে scaleX), সরাসরি DOM-এ বসানো — React state বা re-render নেই (D-39)।
  // JavaScript আসার আগে (বা না চললে) প্রতিটা tab-এর নিজের border দাগ দেখায়; দাগ প্রস্তুত হলে
  // root-এ `data-indicator="ready"` বসে আর tab-এর border লুকায়।
  useLayoutEffect(() => {
    const root = rootRef.current;
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!root || !list || !indicator) return;
    const place = () => {
      const tab = tabRefs.current[selected];
      if (!tab || tab.offsetWidth === 0) return;
      const first = root.dataset.indicator !== "ready";
      // প্রথমবার সরার animation ছাড়া সোজা জায়গায়, পরে সরে যায়
      if (first) indicator.style.transition = "none";
      indicator.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth / 100})`;
      if (first) {
        void indicator.offsetWidth; // browser-কে আগে জায়গা বসাতে বাধ্য করা, তারপর transition ফেরানো
        indicator.style.transition = "";
        root.dataset.indicator = "ready";
      }
    };
    place();
    // Font load, window-এর মাপ বা bold লেখায় tab-এর চওড়া বদলালে আবার বসানো
    const observer = new ResizeObserver(place);
    observer.observe(list);
    for (const tab of Object.values(tabRefs.current)) if (tab) observer.observe(tab);
    return () => observer.disconnect();
  }, [selected]);

  const idKey = ids.join(",");
  useEffect(() => {
    const known = idKey.split(",");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scrollToTabs = (behavior: ScrollBehavior) => {
      if (!known.includes(readHash())) return;
      requestAnimationFrame(() => alignToTabs(markerRef.current, behavior, false));
    };
    scrollToTabs("auto");
    const onHash = () => scrollToTabs(reduce ? "auto" : "smooth");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [idKey]);

  return (
    <div ref={rootRef} data-tab={selected} className="group/tabs">
      {/* Tab-এর বার কোথায় শুরু তা মাপার অদৃশ্য দাগ (বার নিজে sticky, তাই তাকে দিয়ে মাপা যায় না) */}
      <div ref={markerRef} aria-hidden="true" />
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className={cn(
          "sticky top-[65px] z-20 -mx-4 mt-5 flex overflow-x-auto border-y bg-background px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "lg:top-[73px] lg:mx-0 lg:mt-0 lg:gap-1 lg:overflow-visible lg:border-t-0 lg:px-0"
        )}
      >
        {tabs.map((tab) => {
          const active = tab.id === selected;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`course-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`course-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => select(tab.id)}
              className={cn(
                "flex min-h-12 flex-[1_0_auto] items-center justify-center border-b-[3px] px-2.5 text-[15px] whitespace-nowrap transition-colors",
                "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary",
                "lg:min-h-[52px] lg:flex-none lg:px-[18px] lg:text-base",
                active
                  ? "border-primary font-bold text-primary"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground",
                // সরে যাওয়া দাগ প্রস্তুত হলে tab-এর নিজের দাগ লুকানো
                "group-data-[indicator=ready]/tabs:border-transparent",
                tab.id === "details" && "lg:hidden",
                // Hydration-এর আগে desktop-এ "বিস্তারিত" বাছা থাকলেও সিলেবাস চালু দেখানো (CSS দিয়ে)
                tab.id === "syllabus" &&
                  "lg:group-data-[tab=details]/tabs:border-primary lg:group-data-[tab=details]/tabs:font-bold lg:group-data-[tab=details]/tabs:text-primary"
              )}
            >
              {tab.label}
            </button>
          );
        })}
        {/* সরে যাওয়া দাগ: ১০০px চওড়া ধরে scaleX দিয়ে tab-এর মাপে; প্রস্তুত হওয়ার আগে অদৃশ্য */}
        <span
          ref={indicatorRef}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[3px] w-[100px] origin-left bg-primary opacity-0 transition-transform duration-300 ease-out group-data-[indicator=ready]/tabs:opacity-100 motion-reduce:transition-none"
        />
      </div>

      {/* সব panel HTML-এ থাকে (search engine সিলেবাস ইত্যাদি পায়), না-বাছা panel CSS-এ লুকানো */}
      {tabs.map((tab) => (
        <section
          key={tab.id}
          role="tabpanel"
          id={`course-panel-${tab.id}`}
          aria-labelledby={`course-tab-${tab.id}`}
          className={cn(
            "pt-5 lg:pt-8",
            tab.id === selected ? "block" : "hidden",
            tab.id === "details" && "lg:hidden",
            tab.id === "syllabus" && "lg:group-data-[tab=details]/tabs:block"
          )}
        >
          {tab.content}
        </section>
      ))}
    </div>
  );
}
