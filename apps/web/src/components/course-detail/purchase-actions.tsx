"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckIcon, ClockIcon, LoaderCircleIcon, PlayIcon, ShoppingCartIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { VideoButton, type VideoRequest } from "@/components/video/video-dialog";
import { useCoursePurchase } from "./course-purchase-state";

/** কেনার card-এর নিচের অংশ, অবস্থা অনুযায়ী (spec 3.4); সব লেখা server-এ তৈরি (D-32) */
export type PurchaseActionsData =
  | {
      kind: "paid";
      /** C-B07: কেনার ধাপ (checkout C-02-এর route নেই, তাই cart); visitor-এ আগে login */
      buyNowHref: string;
      cartHref: string;
      howToBuyVideo: VideoRequest | null;
      labels: { buyNow: string; addToCart: string; inCart: string; viewCart: string; howToBuy: string };
    }
  /** পরীক্ষা দিয়ে পরের লেকচার খোলে এমন কোর্স (Layout-2); পরীক্ষা আসে ধাপ ৪-৫-এ, তার আগে বিক্রি বন্ধ (D-301) */
  | { kind: "soon"; text: string }
  | { kind: "free"; labels: { freeEnroll: string } }
  | { kind: "pending"; title: string; text: string; statusHref: string; statusLabel: string }
  | { kind: "enrolled"; note: string; startLabel: string; startHref: string };

const primaryButton =
  "flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary text-[17px] font-semibold text-primary-foreground shadow-[0_6px_16px_rgb(204_0_102/0.22)] transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0";
const outlineButton =
  "flex h-[52px] w-full items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-primary bg-card text-[17px] font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function PurchaseActions({ data }: { data: PurchaseActionsData }) {
  return (
    <div className="flex flex-col gap-3 pt-1">
      {data.kind === "paid" && <PaidActions data={data} />}

      {data.kind === "soon" && (
        <p className="flex min-h-[52px] items-center justify-center gap-2 rounded-[10px] bg-muted px-4 text-center text-[16px] font-semibold text-muted-foreground">
          <ClockIcon aria-hidden="true" className="size-5 shrink-0" />
          {data.text}
        </p>
      )}

      {/* ফ্রি course (UI-29, DEC-06, D-121): এক চাপে enroll → student; visitor-এ আগে login popup */}
      {data.kind === "free" && <FreeEnrollButton label={data.labels.freeEnroll} />}

      {/* ম্যানুয়াল পেমেন্ট যাচাই বাকি (FR-PAY-05, 06): কেনার button নেই */}
      {data.kind === "pending" && (
        <>
          <div role="status" className="flex gap-3 rounded-[10px] bg-secondary p-3.5 text-secondary-foreground">
            <ClockIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
            <div className="flex flex-col gap-1">
              <p className="text-[16px] font-bold">{data.title}</p>
              <p className="text-sm leading-relaxed">{data.text}</p>
            </div>
          </div>
          <Link href={data.statusHref} className={outlineButton}>
            {data.statusLabel}
          </Link>
        </>
      )}

      {data.kind === "enrolled" && <EnrolledActions data={data} />}

      <BuyingProblemLine />
    </div>
  );
}

function BuyingProblemLine() {
  const { problem } = useCoursePurchase();
  const t = useTranslations("Purchase.problems");
  return (
    <p role="alert" className="text-sm font-semibold text-destructive empty:hidden">
      {problem && t(problem)}
    </p>
  );
}

function FreeEnrollButton({ label }: { label: string }) {
  const { isLoggedIn, enrollFree, isEnrolling } = useCoursePurchase();
  return (
    <button
      type="button"
      aria-haspopup={isLoggedIn ? undefined : "dialog"}
      aria-busy={isEnrolling}
      disabled={isEnrolling}
      onClick={enrollFree}
      className={cn(primaryButton, "disabled:opacity-80")}
    >
      {isEnrolling && <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />}
      {label}
    </button>
  );
}

/** Enrolled: "ক্লাস শুরু করো"/"ক্লাস চালিয়ে যাও" → কোর্সের ভেতরের page (D-09) */
function EnrolledActions({ data }: { data: Extract<PurchaseActionsData, { kind: "enrolled" }> }) {
  const { takeEnrollFocus } = useCoursePurchase();
  const startRef = useRef<HTMLAnchorElement>(null);
  // এইমাত্র ফ্রি এনরোল হলে "ফ্রি এনরোল" button মুছে গেছে — focus নতুন button-এ (keyboard-এ জায়গা না হারায়)
  useEffect(() => {
    if (takeEnrollFocus()) startRef.current?.focus();
  }, [takeEnrollFocus]);

  return (
    <>
      <p
        role="status"
        className="flex items-center justify-center gap-2 text-[16px] font-semibold text-success"
      >
        <CheckIcon aria-hidden="true" className="size-5" strokeWidth={2.5} />
        {data.note}
      </p>
      <Link ref={startRef} href={data.startHref} className={primaryButton}>
        <PlayIcon aria-hidden="true" className="size-5 fill-current" />
        {data.startLabel}
      </Link>
    </>
  );
}

function PaidActions({ data }: { data: Extract<PurchaseActionsData, { kind: "paid" }> }) {
  const { inCart, isLoggedIn, addToCart, buyNow } = useCoursePurchase();
  // "কার্টে যোগ" চাপার পর button-টা link হয়ে যায়; focus যেন হারিয়ে না যায়, তাই নতুন link-এ ফেরানো
  const cartLinkRef = useRef<HTMLAnchorElement>(null);

  return (
    <>
      {/* C-B07: cart-এ যোগ করে কেনার ধাপে (checkout C-02-এর route এখনো নেই, তাই cart);
          visitor-এ আগে login popup, login হলে একই কাজ (A-B03) */}
      <button
        type="button"
        aria-haspopup={isLoggedIn ? undefined : "dialog"}
        onClick={() => buyNow(data.buyNowHref)}
        className={primaryButton}
      >
        {data.labels.buyNow}
      </button>

      {inCart ? (
        // C-B06: "কার্টে আছে ✓ · কার্ট দেখো" → C-01
        <Link ref={cartLinkRef} href={data.cartHref} className={outlineButton}>
          <CheckIcon aria-hidden="true" className="size-5" strokeWidth={2.5} />
          {data.labels.inCart}
          <span aria-hidden="true" className="font-normal">
            ·
          </span>
          <span className="underline underline-offset-4">{data.labels.viewCart}</span>
        </Link>
      ) : (
        <button
          type="button"
          aria-haspopup={isLoggedIn ? undefined : "dialog"}
          onClick={() => addToCart(() => cartLinkRef.current?.focus())}
          className={outlineButton}
        >
          <ShoppingCartIcon aria-hidden="true" className="size-5" />
          {data.labels.addToCart}
        </button>
      )}

      {data.howToBuyVideo && (
        <VideoButton
          video={data.howToBuyVideo}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-md text-[15px] font-semibold hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <PlayIcon aria-hidden="true" className="size-4 fill-current" />
          {data.labels.howToBuy}
        </VideoButton>
      )}
    </>
  );
}
