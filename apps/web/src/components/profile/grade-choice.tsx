"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChoiceField } from "@/components/auth/profile-prompt";
import { saveGrade } from "@/lib/save-grade";

/** D-12-এর "শ্রেণি" ঘর, আসল API-র সাথে (D-321): চরিত্রের মতো চাপলেই সেভ হয়। সেভ না হলে আগেরটায় ফেরে। */
export function GradeChoice({
  grades,
  initial,
  labels,
}: {
  grades: { slug: string; name: string }[];
  /** বাছা শ্রেণির id */
  initial: string | null;
  labels: { grade: string; saved: string; failed: string };
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [message, setMessage] = useState<"saved" | "failed" | null>(null);
  const [isPending, startSave] = useTransition();

  const choose = (id: string) => {
    if (id === value || isPending) return;
    const before = value;
    setValue(id);
    setMessage(null);
    startSave(async () => {
      const ok = await saveGrade(id);
      if (!ok) setValue(before);
      setMessage(ok ? "saved" : "failed");
      if (ok) router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      <ChoiceField label={labels.grade} hideLabel options={grades} selected={value} onChoose={choose} />
      <p role="status" className={message === "failed" ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-success"}>
        {message && labels[message]}
      </p>
    </div>
  );
}
