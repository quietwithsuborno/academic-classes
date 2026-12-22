"use client";

import { useRouter } from "next/navigation";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

// অনুমোদনের তালিকায় বিষয় বাছা (wireframe Q04-List): বদলালেই URL-এ `?subject=`, তালিকা server-এ ছাঁকা।
// `hrefs` server-এ বানানো (বাকি filter রেখে), তাই এখানে শুধু যাওয়া।
export function QbReviewSubject({
  label,
  value,
  options,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; href: string }[];
}) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm font-semibold">
      {label}
      <span className="relative">
        <select
          value={value}
          onChange={(event) => {
            const next = options.find((item) => item.value === event.target.value);
            if (next) router.push(next.href, { scroll: false });
          }}
          className={cn("h-11 min-w-44 appearance-none rounded-[10px] border bg-card pr-9 pl-3 text-[15px] font-normal", focusRing)}
        >
          {options.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>
    </label>
  );
}
