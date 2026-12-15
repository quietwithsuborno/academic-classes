"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Player আর page-এর বাকি অংশের মধ্যে ভাগ করা অবস্থা: "বড় করে দেখো" (theater) চালু হলে ভিডিও দুই কলাম জুড়ে,
 * ভিডিও শেষ (ended) হলে অধ্যায়ের তালিকায় "এখন দেখছ"-র জায়গায় "এইমাত্র শেষ"।
 */
export const LectureViewContext = createContext<{
  theater: boolean;
  setTheater: (value: boolean) => void;
  ended: boolean;
  setEnded: (value: boolean) => void;
}>({
  theater: false,
  setTheater: () => {},
  ended: false,
  setEnded: () => {},
});

export const useLectureView = () => useContext(LectureViewContext);

/** Server-এ আঁকা দুটো রূপের একটা: ভিডিও চলছে, না এইমাত্র শেষ হলো */
export function EndedSwitch({ watching, ended }: { watching: ReactNode; ended: ReactNode }) {
  return useLectureView().ended ? ended : watching;
}
