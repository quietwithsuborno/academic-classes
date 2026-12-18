"use client";

import { useSyncExternalStore } from "react";
import { CheckCircle2Icon } from "lucide-react";

// প্রশ্নব্যাংকের ছোট বার্তা ("অনুমোদনের জন্য পাঠানো হয়েছে")। কাজের পর সারিটা তালিকা থেকে সরে যায় (refresh),
// তাই বার্তা সারির ভেতরে না রেখে layout-এর নিচে একটা জায়গায়। বাইরের store (useSyncExternalStore), ৪ সেকেন্ড পরে নিজে মোছে।
// role="status": screen reader পড়ে। নড়াচড়া শুধু opacity/transform (D-39)।

let message: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function emit(next: typeof message) {
  message = next;
  listeners.forEach((listener) => listener());
}

export function showQbToast(text: string) {
  clearTimeout(timer);
  emit({ id: Date.now(), text });
  timer = setTimeout(() => emit(null), 4000);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function QbToastRegion() {
  const current = useSyncExternalStore(subscribe, () => message, () => null);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      {current && (
        <p
          key={current.id}
          className="flex items-center gap-2 rounded-[10px] bg-foreground px-4 py-3 text-[15px] font-semibold text-background shadow-lg animate-in fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none"
        >
          <CheckCircle2Icon aria-hidden="true" className="size-5 shrink-0" />
          {current.text}
        </p>
      )}
    </div>
  );
}
