"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MascotPicker } from "@/components/common/mascot-picker";
import { saveMascot } from "@/lib/save-mascot";
import type { Mascot } from "@/lib/types";

/** D-12-এর "আমার চরিত্র" (D-304): চাপলেই সেভ হয়, আলাদা button নেই। সেভ না হলে আগেরটায় ফেরে। */
export function MascotCard({
  initial,
  viaApi,
  labels,
}: {
  initial: Mascot | null;
  viaApi: boolean;
  labels: { title: string; hint: string; names: Record<Mascot, string>; saved: string; failed: string };
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState<"saved" | "failed" | null>(null);
  const [isPending, startSave] = useTransition();

  const choose = (mascot: Mascot) => {
    if (mascot === value || isPending) return;
    const before = value;
    setValue(mascot);
    setMessage(null);
    startSave(async () => {
      const ok = await saveMascot(mascot, viaApi);
      if (!ok) setValue(before);
      setMessage(ok ? "saved" : "failed");
      if (ok) router.refresh();
    });
  };

  return (
    <section aria-labelledby="profile-mascot" className="clay flex flex-col gap-3 border bg-card p-4 lg:p-5">
      <div>
        <h2 id="profile-mascot" className="text-lg font-bold">
          {labels.title}
        </h2>
        <p className="text-sm text-muted-foreground">{labels.hint}</p>
      </div>
      <MascotPicker value={value} onChoose={choose} label={labels.title} names={labels.names} compact />
      <p role="status" className={message === "failed" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>
        {message && labels[message]}
      </p>
    </section>
  );
}
