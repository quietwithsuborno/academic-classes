"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { ReasonDialog } from "@/components/staff/reason-dialog";
import { StaffCard } from "@/components/staff/staff-card";
import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { StudentDetails } from "@/lib/api/staff-types";
import { resultOf } from "@/lib/member-form";
import { cn } from "@/lib/utils";

/** হলে null, না হলে কারণ। API পর্যন্ত পৌঁছালে page নতুন করে আনা: হয়তো আরেকজন এর মাঝে কিছু বদলেছেন। */
function useFinish() {
  const t = useTranslations("Admin.results");
  const router = useRouter();
  return (answer: Answered<unknown>, done: string) => {
    if (answer.ok) showQbToast(done);
    if (answer.ok || answer.reached) router.refresh();
    return answer.ok ? null : t(resultOf(answer));
  };
}

/** "[নাম]-এর account": login বন্ধ আর চালু (SU-B13, B14) */
export function StudentAccount({ student: { id, name, status } }: { student: Pick<StudentDetails, "id" | "name" | "status"> }) {
  const t = useTranslations("StudentAdmin.account");
  const finish = useFinish();
  const [open, setOpen] = useState<"suspend" | "unsuspend" | null>(null);

  const change = async (kind: "suspend" | "unsuspend", reason: string) =>
    finish(
      await ask<unknown>(api.POST(`/api/v1/users/{id}/${kind}`, { params: { path: { id } }, body: { reason }, signal: answerTime() })),
      t(`${kind}.done`, { name }),
    );

  const isClosed = status === "suspended";
  return (
    <StaffCard title={t("title", { name })}>
      <button type="button" onClick={() => setOpen(isClosed ? "unsuspend" : "suspend")} className={cn(isClosed ? filledButton : outlineButton, "self-start")}>
        {t(isClosed ? "unsuspend.open" : "suspend.open")}
      </button>
      {open && (
        <ReasonDialog
          title={t(`${open}.title`, { name })}
          reasonLabel={t(`${open}.reason`, { name })}
          whoSees={t("whoSees")}
          confirmLabel={t(`${open}.confirm`, { name })}
          cancelLabel={t("no")}
          onConfirm={(reason) => change(open, reason)}
          onClose={() => setOpen(null)}
        >
          <p>{t(`${open}.text`, { name })}</p>
          {open === "suspend" && <p>{t("suspend.kept")}</p>}
        </ReasonDialog>
      )}
    </StaffCard>
  );
}

/** একবারে সবচেয়ে বেশি ৩ বার (API-র মাপ) */
const counts = [1, 2, 3];

/** "Device বদলের সুযোগ দিন" (SU-B12): যা বাকি আছে তার সাথে যোগ হয় */
export function GiveDeviceChanges({ student: { id, name }, isUrgent }: { student: Pick<StudentDetails, "id" | "name">; isUrgent: boolean }) {
  const t = useTranslations("StudentAdmin.give");
  const ta = useTranslations("StudentAdmin.account");
  const finish = useFinish();
  const [isOpen, setIsOpen] = useState(false);
  const [count, setCount] = useState(1);

  const give = async (reason: string) => {
    const answer = await ask<unknown>(
      api.POST("/api/v1/users/{id}/device-changes", { params: { path: { id } }, body: { count, reason }, signal: answerTime() }),
    );
    // API-র নিজের উত্তর না এলেও সুযোগ যোগ হয়ে থাকতে পারে; না দেখে আবার চাপলে দুবার যোগ হতো
    if (!answer.ok && !answer.code) return t("unsure");
    return finish(answer, t("done", { name, count }));
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setCount(1);
          setIsOpen(true);
        }}
        className={cn(isUrgent ? filledButton : outlineButton, "self-start")}
      >
        {t("open")}
      </button>
      {isOpen && (
        <ReasonDialog
          title={t("title", { name })}
          reasonLabel={t("reason", { name })}
          whoSees={ta("whoSees")}
          confirmLabel={t("confirm", { count })}
          cancelLabel={ta("no")}
          onConfirm={give}
          onClose={() => setIsOpen(false)}
        >
          <fieldset className="min-w-0">
            <legend className="pb-1.5 text-sm font-semibold">{t("howMany")}</legend>
            <div className="grid grid-cols-3 gap-2">
              {counts.map((one) => (
                <label
                  key={one}
                  className="flex min-h-[50px] cursor-pointer items-center gap-2 rounded-2xl border-[1.5px] bg-card px-3 text-[15px] font-semibold transition-colors hover:border-primary/40 has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
                >
                  <input type="radio" name="count" checked={one === count} onChange={() => setCount(one)} className="size-5 shrink-0 accent-primary outline-none" />
                  {t("times", { count: one })}
                </label>
              ))}
            </div>
          </fieldset>
        </ReasonDialog>
      )}
    </>
  );
}
