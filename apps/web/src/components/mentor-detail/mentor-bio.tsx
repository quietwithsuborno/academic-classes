"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";

// P-12-এর পরিচিতি (MD-B02; canvas 07, 09): বড় হলে শুরুতে ৩ লাইন, "আরো দেখুন"-এ পুরোটা, "কম দেখুন"-এ আবার ছোট।
// ছোট লেখায় (`long` false) button নেই। কাটা হয় CSS-এ (line-clamp), তাই পুরো লেখা HTML-এ থাকে।
export function MentorBio({ text, long, labels }: { text: string; long: boolean; labels: { more: string; less: string } }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="flex flex-col items-start gap-1">
      <p id={id} className={cn("text-[15px] leading-relaxed lg:text-base", long && !expanded && "line-clamp-3")}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="min-h-11 rounded-md text-[15px] font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
        >
          {expanded ? labels.less : labels.more}
        </button>
      )}
    </div>
  );
}
