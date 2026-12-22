"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDownIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { qbSetReportOwner } from "@/lib/mock-data/question-bank-reports-actions";
import { cn } from "@/lib/utils";

// Q-05 "ঠিক করার দায়িত্ব" (spec §৭: শুরুতে যিনি যোগ করেছেন, বদলানো যায়)। বদলালেই রাখা, তারপর page আবার আঁকা
// ("আমার দায়িত্বে"-র সংখ্যা আর সারির নাম বদলায়)। ঠিক হয়ে যাওয়া প্রশ্নে select না, শুধু লেখা (page-এ)।
export function QbReportOwner({
  id,
  label,
  value,
  options,
  labels,
}: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  labels: { saved: string; failed: string; permission: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-semibold">
      {label}
      <span className="relative min-w-0 basis-full sm:basis-auto">
        <select
          value={value}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value;
            startTransition(async () => {
              const result = await qbSetReportOwner(id, next);
              if (result.ok) {
                showQbToast(labels.saved);
                router.refresh();
              } else showQbToast(result.reason === "permission" ? labels.permission : labels.failed);
            });
          }}
          className={cn("h-11 w-full min-w-0 appearance-none rounded-[10px] border bg-card pr-9 pl-3 text-[15px] font-normal sm:min-w-64", focusRing)}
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
