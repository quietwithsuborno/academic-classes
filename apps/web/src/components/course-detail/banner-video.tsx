"use client";

import type { ReactNode } from "react";
import { PlayIcon } from "lucide-react";
import { useVideoDialog } from "@/components/video/video-dialog";

// কেনার card-এর ব্যানারে overview ভিডিও (C-B12, C-B13; P3-7)।
// শুরুতে শুধু ব্যানার ছবি (children, server-এ তৈরি `next/image`) আর আমাদের play icon; YouTube-এর ভারী
// player page খোলার সময় নামে না। ব্যানারের যেকোনো জায়গায় চাপলে ভিডিও page-এর popup player-এ খোলে,
// ব্যানার থেকেই বড় হয়ে (D-120), আর বন্ধ করলে ব্যানারে ফিরে যায় (D-128)। আগে card-এর ভেতরেই
// চলত, কিন্তু থামিয়ে ছবিতে ফেরার উপায় ছিল না (developer, 4 Dec)।
// Mobile/desktop-এর মাপ (১৬:৯, নিচু screen-এ ২১:৯) বাইরের মোড়ক ঠিক করে; এখানে শুধু পুরো জায়গা ভরা।
export function BannerVideo({
  videoId,
  title,
  playLabel,
  children,
}: {
  videoId: string;
  /** Popup-এর শিরোনাম, যেমন "[কোর্সের নাম] — ওভারভিউ ভিডিও" */
  title: string;
  /** "কোর্সের ওভারভিউ ভিডিও চালু করুন" */
  playLabel: string;
  children: ReactNode;
}) {
  const openVideo = useVideoDialog();

  return (
    <>
      {children}
      <button
        type="button"
        aria-label={playLabel}
        aria-haspopup="dialog"
        onClick={(event) => openVideo({ videoId, title }, event.currentTarget)}
        className="group/play absolute inset-0 flex items-center justify-center bg-black/10 transition-colors hover:bg-black/20 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-primary"
      >
        <span className="relative flex size-16 items-center justify-center">
          {/* বলয়: ধীরে বড় হয়ে মিলিয়ে যায়; reduce-motion-এ animation নেই, শুধু স্থির হালকা বলয় (C-B13) */}
          <span
            aria-hidden="true"
            className="absolute inset-0 scale-[1.2] rounded-full bg-white/40 animate-play-ring motion-reduce:animate-none"
          />
          <span
            aria-hidden="true"
            className="relative flex size-16 items-center justify-center rounded-full bg-white text-primary shadow-[0_6px_20px_rgb(0_0_0/0.25)] animate-play-breathe group-hover/play:scale-105 motion-reduce:animate-none"
          >
            {/* ত্রিভুজ চোখে মাঝখানে দেখাতে সামান্য ডানে সরানো */}
            <PlayIcon className="ml-1 size-7 fill-current" />
          </span>
        </span>
      </button>
    </>
  );
}
