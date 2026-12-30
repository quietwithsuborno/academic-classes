"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { useLoginDialog } from "@/components/auth/login-dialog";
import { useLoginIntent } from "@/components/auth/login-intent";
import { type BuyingProblem, type CourseRef, useBuying } from "@/components/purchase/use-buying";

type CoursePurchaseState = {
  inCart: boolean;
  /** Login করা (user বা student) */
  isLoggedIn: boolean;
  /**
   * Cart-এ যোগ; যোগ হওয়ার পর `onAdded` (যেমন নতুন "কার্ট দেখো" link-এ focus)।
   * Visitor-এ আগে login popup, login হলে নিজে থেকে যোগ (A-B03, D-118)।
   */
  addToCart: (onAdded?: () => void) => void;
  /** "এখনই কিনুন": cart-এ যোগ (server-এ সেভ হওয়া পর্যন্ত অপেক্ষা) → কেনার ধাপ; visitor-এ আগে login */
  buyNow: (href: string) => void;
  /** ফ্রি এনরোল (D-121): visitor-এ আগে login; তারপর enroll → page নতুন অবস্থায় (card "এনরোলড", header-এ ড্যাশবোর্ড) */
  enrollFree: () => void;
  /** এনরোল চলছে (button-এ অপেক্ষার চিহ্ন) */
  isEnrolling: boolean;
  /** শেষ চাপে কাজ হয়নি কেন; কিছু না হলে null */
  problem: BuyingProblem | null;
  /** এনরোলের পর একবার true দেয় — নতুন "ক্লাস শুরু করো" button focus নেয় (আগের button মুছে যায়) */
  takeEnrollFocus: () => boolean;
  /** কেনার card-এর button screen-এর উপর দিয়ে বেরিয়ে গেছে — mobile-এর ভাসমান button তখন দেখা দেয় (C-B04) */
  cardPassed: boolean;
  setCardPassed: (passed: boolean) => void;
};

const CoursePurchaseContext = createContext<CoursePurchaseState | null>(null);

// P-03-এর কেনার card আর mobile-এর ভাসমান button দুজনেরই যা জানা দরকার (spec 3.4, C-B04):
// - Cart: card-এ "কার্টে যোগ করুন" চাপলে card-এ "কার্টে আছে ✓", ভাসমান ২য় button "কার্ট দেখো",
//   আর cart-এ সেভ (`useBuying`) → header-এর সংখ্যা বাড়ে (D-123)।
// - Card পার হয়েছে কিনা: `PurchaseCardWatch` (card-এর ভেতরে) জানায়, ভাসমান button শোনে।
export function CoursePurchaseProvider({
  course,
  initialInCart,
  isLoggedIn,
  children,
}: {
  course: CourseRef;
  initialInCart: boolean;
  /** Login করা (user বা student) থাকলে true */
  isLoggedIn: boolean;
  children: ReactNode;
}) {
  const [inCart, setInCart] = useState(initialInCart);
  const [cardPassed, setCardPassed] = useState(false);
  const openLogin = useLoginDialog();
  const router = useRouter();
  const [, startSaving] = useTransition();
  const buying = useBuying();
  const courseSlug = course.slug;
  const [problem, setProblem] = useState<BuyingProblem | null>(null);
  /** ব্যর্থ হলে কারণ দেখায়, আর page নতুন হয়: হয়তো কোর্সটা আগেই কেনা, বা দাম বদলেছে */
  const succeeded = (outcome: Awaited<ReturnType<typeof buying.addToCart>>) => {
    setProblem(outcome.ok ? null : outcome.problem);
    if (!outcome.ok) router.refresh();
    return outcome.ok;
  };

  // Cart-এ যোগ (D-123): card সাথে সাথে বদলায় (optimistic), পেছনে সেভ হয়, না হলে আগের অবস্থায় ফেরে;
  // তারপর `router.refresh()` — header-এর cart-এর সংখ্যা বাড়ে (D-122)।
  const onAddedRef = useRef<(() => void) | undefined>(undefined);
  const saveToCart = () => {
    // flushSync: button → link বদল সাথে সাথে DOM-এ, যাতে onAdded-এ নতুন link-এ focus দেওয়া যায় (D-108)
    flushSync(() => setInCart(true));
    onAddedRef.current?.();
    startSaving(async () => {
      if (succeeded(await buying.addToCart(course))) router.refresh();
      else setInCart(initialInCart);
    });
  };
  const addToCart = (onAdded?: () => void) => {
    onAddedRef.current = onAdded;
    if (isLoggedIn) saveToCart();
    else openLogin({ type: "cart.add", courseSlug });
  };

  const [isEnrolling, startEnrolling] = useTransition();
  const enrollFocusRef = useRef(false);
  const enroll = () =>
    startEnrolling(async () => {
      if (!succeeded(await buying.takeFree(course))) return;
      enrollFocusRef.current = true;
      router.refresh();
    });
  const enrollFree = () => {
    if (isLoggedIn) enroll();
    else openLogin({ type: "course.enrollFree", courseSlug });
  };
  const takeEnrollFocus = () => {
    const pending = enrollFocusRef.current;
    enrollFocusRef.current = false;
    return pending;
  };

  const goBuy = (href: string) =>
    startSaving(async () => {
      if (!succeeded(await buying.addToCart(course))) return;
      router.push(href);
      router.refresh(); // header-এর সংখ্যা
    });
  const buyNow = (href: string) => {
    if (isLoggedIn) goBuy(href);
    else openLogin({ type: "cart.buy", courseSlug, path: href });
  };

  // Login-এর আগে চাওয়া কাজ (Google থেকে ফিরে এলেও)
  useLoginIntent((intent) => {
    if (!("courseSlug" in intent) || intent.courseSlug !== courseSlug) return false;
    if (intent.type === "cart.add") saveToCart();
    else if (intent.type === "cart.buy") goBuy(intent.path);
    else enroll();
    return true;
  });

  return (
    <CoursePurchaseContext.Provider value={{
        inCart,
        isLoggedIn,
        addToCart,
        buyNow,
        enrollFree,
        isEnrolling,
        problem,
        takeEnrollFocus,
        cardPassed,
        setCardPassed,
      }}>
      {children}
    </CoursePurchaseContext.Provider>
  );
}

export function useCoursePurchase() {
  const state = useContext(CoursePurchaseContext);
  if (!state) throw new Error("useCoursePurchase: CoursePurchaseProvider-এর ভেতরে ব্যবহার করতে হবে");
  return state;
}

/**
 * কেনার card-এর একদম শেষে বসানো অদৃশ্য দাগ। দাগটা header-এর নিচের ~১০০px রেখার উপরে চলে গেলে
 * "card পার হয়েছে" (rootMargin -১৬০px = sticky header ৬৪px + ~১০০px; ততক্ষণে কেনার button চোখের বাইরে,
 * আর ছোট page-এ — যেমন ফ্রি course — একদম নিচে গিয়েও যেন ওঠে)।
 *
 * কেন card-এর ভেতরে, `document.getElementById` দিয়ে বাইরে থেকে না (P3-8-এ পাওয়া): dev-এ page খোলার
 * ~১ সেকেন্ড পর card-এর DOM node একবার বদলে যায় (streaming)। বাইরের observer আগে চললে মুছে যাওয়া
 * পুরোনো node দেখতে থাকত, button কখনো উঠত কখনো না। এই component card-এর সাথেই নতুন করে mount হয়,
 * তাই সবসময় আসল node দেখে। IntersectionObserver, scroll listener না (D-39)।
 */
export function PurchaseCardWatch() {
  const { setCardPassed } = useCoursePurchase();
  const markerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const marker = markerRef.current;
    if (!marker) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // দ্রুত scroll-এ একসাথে কয়েকটা entry আসতে পারে; শেষেরটাই নতুন অবস্থা
        const entry = entries[entries.length - 1];
        const rootTop = entry.rootBounds?.top ?? 0;
        // শুধু উপরে বেরোলে, নিচে না: card page-এর একদম উপরে, নিচে থাকা মানে এখনো পৌঁছায়নি
        setCardPassed(!entry.isIntersecting && entry.boundingClientRect.top < rootTop);
      },
      { rootMargin: "-160px 0px 0px 0px" }
    );
    observer.observe(marker);
    return () => observer.disconnect();
  }, [setCardPassed]);

  return <div ref={markerRef} aria-hidden="true" className="h-px" />;
}
