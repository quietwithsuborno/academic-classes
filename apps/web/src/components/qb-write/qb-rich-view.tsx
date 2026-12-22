"use client";

import { useEffect, useRef } from "react";
import { sanitizeQbRich } from "@/lib/qb-rich";
import { cn } from "@/lib/utils";
import { fillEmbeds } from "./qb-embeds";

// ঘরের লেখা শুধু দেখানো (Q3-6: শিক্ষার্থীর preview, নিবিড়ের বদলের আগে-পরে, একই রকম প্রশ্নের সতর্কতা)।
// লেখাটা আগে `sanitizeQbRich` দিয়ে পরিষ্কার (editor-এর innerHTML-এ MathML/`<img>` থাকে, সেগুলো বাদ পড়ে),
// তারপর খালি `data-eq` / `data-fig` span সমীকরণ আর ছবি দিয়ে ভরা (`fillEmbeds`, editor-এর একই পথ)।
// ভেতরের DOM React নিজে বানায় না (innerHTML), তাই ভরার কাজ effect-এ; লেখা বদলালে আবার।

export function QbRichView({
  html,
  fallback,
  className,
  id,
  inline = false,
}: {
  html: string;
  /** ছবির "ছবি না এলে" লেখা খালি হলে যা দেখায় */
  fallback: string;
  className?: string;
  id?: string;
  /** লেখার লাইনের ভেতরে (`<del>` / `<ins>`): span */
  inline?: boolean;
}) {
  const box = useRef<HTMLElement>(null);
  const clean = sanitizeQbRich(html);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    element.innerHTML = clean;
    fillEmbeds(element, fallback);
    // দেখানোর জায়গায় কিছু চাপা যায় না (editor-এর মতো বদলানোর পথ নেই)
    element.querySelectorAll<HTMLElement>("[contenteditable]").forEach((node) => node.removeAttribute("contenteditable"));
  }, [clean, fallback]);

  const classes = cn("qb-rich qb-rich-view min-w-0 break-words", className);
  return inline ? (
    <span ref={box as React.RefObject<HTMLSpanElement>} id={id} className={classes} />
  ) : (
    <div ref={box as React.RefObject<HTMLDivElement>} id={id} className={classes} />
  );
}
