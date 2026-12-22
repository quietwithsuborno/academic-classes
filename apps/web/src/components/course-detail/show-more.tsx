"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * তালিকার প্রথম কয়টা দেখিয়ে বাকিগুলো "সব … দেখুন (+N)" button-এ (C-B15, C-B18)।
 * তালিকা server-এ তৈরি হয়ে children হিসেবে আসে; বাড়তি item-গুলোর class-এ আগে থেকেই
 * `group-data-[expanded=false]/more:hidden` (দেখুন `showMoreItemClass`)। এখানে শুধু খোলা/বন্ধ অবস্থা।
 * Mobile আর desktop-এ শুরুতে কয়টা দেখায় আলাদা হতে পারে, তাই +N-এর লেখাও দুটো।
 */
export function ShowMore({
  children,
  labels,
  hiddenCount,
}: {
  children: ReactNode;
  labels: { moreMobile: string; moreDesktop: string; less: string };
  /** লুকানো item-এর সংখ্যা; ০ হলে সেই রূপে button নেই */
  hiddenCount: { mobile: number; desktop: number };
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const noButtonMobile = hiddenCount.mobile === 0;
  const noButtonDesktop = hiddenCount.desktop === 0;
  if (noButtonMobile && noButtonDesktop) return <>{children}</>;

  return (
    <div data-expanded={expanded} className="group/more">
      <div id={id}>{children}</div>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((value) => !value)}
        className={cn(
          "mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-primary bg-card px-6 text-base font-semibold text-primary transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:mt-3.5 lg:w-auto",
          noButtonMobile && "max-lg:hidden",
          noButtonDesktop && "lg:hidden"
        )}
      >
        {expanded ? (
          labels.less
        ) : (
          <>
            <span className="lg:hidden">{labels.moreMobile}</span>
            <span className="hidden lg:inline">{labels.moreDesktop}</span>
          </>
        )}
        <ChevronDownIcon
          aria-hidden="true"
          className={cn("size-[18px] transition-transform duration-200 motion-reduce:transition-none", expanded && "rotate-180")}
        />
      </button>
    </div>
  );
}
