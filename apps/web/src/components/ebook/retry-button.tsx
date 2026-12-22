"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircleIcon } from "lucide-react";

/** "আবার চেষ্টা করো": page-এর data server থেকে আবার আনা */
export function RetryButton({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <button type="button" disabled={isPending} onClick={() => startTransition(() => router.refresh())} className={className}>
      {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}
