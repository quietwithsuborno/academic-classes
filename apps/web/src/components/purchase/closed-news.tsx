"use client";

import { useEffect, useState } from "react";
import { InfoIcon } from "lucide-react";
import { useMarkRead } from "@/components/notifications/use-mark-read";

/**
 * কোর্স বন্ধের কারণ "আমার পেমেন্ট"-এর উপরেও, যে ঘণ্টা না দেখে সরাসরি অর্ডার দেখতে এসেছে তার জন্য। দেখলেই পড়া হয়ে যায়, কিন্তু
 * page ছাড়া পর্যন্ত লেখাটা থাকে।
 */
export function ClosedNews({ news }: { news: { id: string; text: string }[] }) {
  const [shown] = useState(news);
  const markRead = useMarkRead();
  useEffect(() => {
    void Promise.all(shown.map(({ id }) => markRead(id)));
  }, [shown, markRead]);
  if (shown.length === 0) return null;
  return (
    <ul className="mb-4 flex flex-col gap-2">
      {shown.map(({ id, text }) => (
        <li key={id} className="flex items-start gap-2.5 rounded-2xl bg-tint-yellow px-3.5 py-3 text-[15px]">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <p className="min-w-0">{text}</p>
        </li>
      ))}
    </ul>
  );
}
