"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// কোর্সের বর্ণনা: ৩ লাইনের পর কেটে "আরো দেখুন", চাপলে ওখানেই পুরোটা খোলে (C-B08, C-B19)।
// লেখা সত্যিই ৩ লাইনের বেশি কিনা browser-এ মেপে দেখা হয় (ResizeObserver); ছোট বর্ণনায় button আসে না।
export function CourseDescription({
  text,
  labels,
  className,
}: {
  text: string;
  labels: { more: string; less: string };
  className?: string;
}) {
  const id = useId();
  const textRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    // setState শুধু observer-এর callback-এ (effect-এর শরীরে না, lint-এর নিয়ম, D-17)।
    // খোলা অবস্থায় কাটা থাকে না, তখন মাপ বদলায় না বলে button "কম দেখুন" হয়েই থাকে।
    const observer = new ResizeObserver(() => {
      setOverflowing(el.scrollHeight > el.clientHeight + 1);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={className}>
      <p
        id={id}
        ref={textRef}
        className={cn(
          "text-[15px] leading-[1.7] whitespace-pre-line text-muted-foreground lg:text-base",
          !expanded && "line-clamp-3"
        )}
      >
        {text}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="mt-0.5 min-h-11 text-[15px] font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-h-0 lg:py-1 lg:text-base"
        >
          {expanded ? labels.less : labels.more}
        </button>
      )}
    </div>
  );
}
