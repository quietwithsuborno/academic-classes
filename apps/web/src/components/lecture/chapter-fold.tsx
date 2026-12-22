"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

/**
 * একটা অধ্যায়ের dropdown (D-10 spec): খোলা-বন্ধ smooth, নিচের অধ্যায় আর পাঁচ button সাথে সাথে সরে।
 * প্রতিটা অধ্যায় নিজের অবস্থা রাখে, তাই একসাথে কয়েকটা খোলা থাকতে পারে।
 * উচ্চতা `grid-template-rows` 0fr → 1fr দিয়ে (P-03-এর সিলেবাসের মতো): শুধু transform দিয়ে নিচের জিনিস সরানো যায় না।
 */
export function ChapterFold({
  header,
  listLabel,
  defaultOpen,
  children,
}: {
  /** অধ্যায়ের নম্বর, নাম, কয়টা শেষ (server-এ বানানো) */
  header: ReactNode;
  listLabel: string;
  defaultOpen: boolean;
  /** লেকচারের `<li>`-গুলো */
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  // চলতি লেকচার ৪টার পরে হলে তালিকার ভেতরে সেটা চোখের সামনে আনা। `scrollIntoView` না — সেটা পুরো page-ও সরায়।
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>("[aria-current]");
    if (list && current) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
  }, []);

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={cn(
          "flex min-h-14 w-full cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-left transition-colors hover:bg-muted motion-reduce:transition-none",
          open && "bg-muted",
          focusRing
        )}
      >
        {header}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn(
            "size-[18px] shrink-0 transition-transform duration-300 ease-out motion-reduce:transition-none",
            open && "rotate-180"
          )}
        />
      </button>
      <div
        id={panelId}
        // বন্ধ থাকলে ভেতরের link-এ Tab বা screen reader যায় না
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {/* ৪টা সারি (৫৬px) + মাঝের ফাঁক = ২৩০px; বেশি হলে ভেতরে scroll */}
          <ul
            ref={listRef}
            aria-label={listLabel}
            className="relative mt-1 flex max-h-[230px] flex-col gap-0.5 overflow-y-auto pr-1 pl-1.5 [scrollbar-width:thin]"
          >
            {children}
          </ul>
        </div>
      </div>
    </>
  );
}
