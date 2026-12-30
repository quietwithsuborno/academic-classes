"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Player বাইরের জন্য যা খোলে */
export type PlayerControl = { getTime: () => number; playFrom: (seconds: number) => void };

/**
 * Player আর page-এর বাকি অংশের মধ্যে ভাগ করা অবস্থা: "বড় করে দেখো" (theater) চালু হলে ভিডিও দুই কলাম জুড়ে,
 * ভিডিও শেষ (ended) হলে অধ্যায়ের তালিকায় "এখন দেখছ"-র জায়গায় "এইমাত্র শেষ"। "আমার নোট" (D-240) এখান দিয়ে ভিডিওর সময় পড়ে আর সেই মুহূর্তে নেয়।
 */
export const LectureViewContext = createContext<{
  theater: boolean;
  setTheater: (value: boolean) => void;
  ended: boolean;
  setEnded: (value: boolean) => void;
  /** Player নিজেকে জানায়; সরে গেলে null */
  registerPlayer: (control: PlayerControl | null) => void;
  /** ভিডিওর এখনকার অবস্থান (পূর্ণ সেকেন্ড) */
  getTime: () => number;
  /** ভিডিও কয়েক অংশে থাকলে কোনটা চলছে (০ থেকে) */
  part: number;
  setPart: (value: number) => void;
  /** সেই মুহূর্তে গিয়ে চালায়, ভিডিও চোখের সামনে আনে */
  playFrom: (seconds: number) => void;
}>({
  theater: false,
  setTheater: () => {},
  ended: false,
  setEnded: () => {},
  registerPlayer: () => {},
  getTime: () => 0,
  playFrom: () => {},
  part: 0,
  setPart: () => {},
});

export const useLectureView = () => useContext(LectureViewContext);

/** Server-এ আঁকা দুটো রূপের একটা: ভিডিও চলছে, না এইমাত্র শেষ হলো */
export function EndedSwitch({ watching, ended }: { watching: ReactNode; ended: ReactNode }) {
  return useLectureView().ended ? ended : watching;
}
