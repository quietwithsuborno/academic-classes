"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon } from "lucide-react";
import { filledButtonLg } from "@/components/common/buttons";
import { type CourseRef, useBuying } from "./use-buying";

/** সময় শেষ হওয়া অর্ডারের কোর্সগুলো আবার কার্টে, তারপর কার্টের page। যেটা আর কেনা যায় না সেটা কার্টেই লেখা থাকে। */
export function ReorderButton({ courses, cartHref, label }: { courses: CourseRef[]; cartHref: string; label: string }) {
  const router = useRouter();
  const buying = useBuying();
  const [isPending, startTransition] = useTransition();
  const reorder = () =>
    startTransition(async () => {
      for (const course of courses) await buying.addToCart(course);
      router.push(cartHref);
      router.refresh();
    });
  return (
    <button type="button" onClick={reorder} disabled={isPending} className={filledButtonLg}>
      {isPending && <Loader2Icon aria-hidden="true" className="size-5 motion-safe:animate-spin" />}
      {label}
    </button>
  );
}
