"use client";

import { type ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextArea } from "@/components/staff/staff-field";
import { routes } from "@/config/site";
import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { MemberDetails } from "@/lib/api/staff-types";
import { isReason, resultOf } from "@/lib/member-form";

/** "[নাম]-এর account" (ST-B14, B15): staff থেকে সরানো আর login বন্ধ দুটো আলাদা কাজ */
export function MemberAccount({
  member,
  courses,
}: {
  member: Pick<MemberDetails, "id" | "name" | "staffRole" | "status">;
  /** Teacher-এর কোর্সের নাম; null: আনা যায়নি */
  courses: string[] | null;
}) {
  const t = useTranslations("MemberAdmin.account");
  const ta = useTranslations("Admin");
  const roleName = useTranslations("Staff.roles");
  const router = useRouter();
  const [open, setOpen] = useState<"remove" | "suspend" | "unsuspend" | null>(null);
  const { id, name, staffRole, status } = member;
  const close = () => setOpen(null);
  const path = { params: { path: { id } } };

  /** হলে null, না হলে কারণ */
  const finish = (answer: Answered<unknown>, done: string, next?: string) => {
    if (answer.ok) showQbToast(done);
    if (answer.ok && next) router.push(next);
    // না হলেও: হয়তো আরেকজন Super Admin এর মাঝে কিছু বদলেছেন
    else if (answer.ok || answer.reached) router.refresh();
    return answer.ok ? null : ta(`results.${resultOf(answer)}`);
  };
  const remove = async () =>
    finish(
      await ask<unknown>(api.PUT("/api/v1/users/{id}/staff-role", { ...path, body: { role: null }, signal: answerTime() })),
      t("remove.done", { name }),
      routes.staffMembers,
    );
  const suspend = async (reason: string) =>
    finish(await ask<unknown>(api.POST("/api/v1/users/{id}/suspend", { ...path, body: { reason }, signal: answerTime() })), t("suspend.done", { name }));
  const unsuspend = async (reason: string) =>
    finish(await ask<unknown>(api.POST("/api/v1/users/{id}/unsuspend", { ...path, body: { reason }, signal: answerTime() })), t("unsuspend.done", { name }));

  return (
    <StaffCard title={t("title", { name })}>
      <div className="flex flex-wrap gap-2.5">
        {status === "suspended" ? (
          <button type="button" onClick={() => setOpen("unsuspend")} className={filledButton}>
            {t("unsuspend.open")}
          </button>
        ) : (
          <>
            <button type="button" onClick={() => setOpen("remove")} className={outlineButton}>
              {t("remove.open")}
            </button>
            <button type="button" onClick={() => setOpen("suspend")} className={outlineButton}>
              {t("suspend.open")}
            </button>
          </>
        )}
      </div>
      {open === "remove" && (
        <StaffConfirm title={t("remove.title", { name })} confirmLabel={t("remove.confirm", { name })} cancelLabel={t("no")} onConfirm={remove} onClose={close}>
          <p>{t("remove.text", { name })}</p>
          <p>
            {t("remove.kept", { name })} {staffRole === "teacher" && (!courses ? t("remove.courses") : courses.length > 0 && t("remove.coursesNamed", { count: courses.length, courses: courses.join(", ") }))} {staffRole === "superAdmin" && t("invitations")}
          </p>
        </StaffConfirm>
      )}
      {open === "suspend" && (
        <ReasonDialog kind="suspend" name={name} onConfirm={suspend} onClose={close}>
          <p>{t("suspend.text", { name })}</p>
          <p>
            {t("suspend.you")} {staffRole === "superAdmin" && t("invitations")}
          </p>
        </ReasonDialog>
      )}
      {open === "unsuspend" && (
        <ReasonDialog kind="unsuspend" name={name} onConfirm={unsuspend} onClose={close}>
          <p>{t("unsuspend.text", { name, role: roleName(staffRole) })}</p>
        </ReasonDialog>
      )}
    </StaffCard>
  );
}

/** কারণ লিখতেই হয়, তার আগে বোতাম বন্ধ */
function ReasonDialog({
  kind,
  name,
  onConfirm,
  onClose,
  children,
}: {
  kind: "suspend" | "unsuspend";
  name: string;
  onConfirm: (reason: string) => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("MemberAdmin.account");
  const ta = useTranslations("Admin");
  const [reason, setReason] = useState("");
  const isTooLong = reason.trim().length > 3 && !isReason(reason);
  return (
    <StaffConfirm
      title={t(`${kind}.title`, { name })}
      confirmLabel={t(`${kind}.confirm`, { name })}
      cancelLabel={t("no")}
      canConfirm={isReason(reason)}
      onConfirm={() => onConfirm(reason.trim())}
      onClose={onClose}
    >
      {children}
      <StaffTextArea label={t(`${kind}.reason`, { name })} value={reason} onChange={setReason} hint={t("whoSees")} error={isTooLong ? ta("problems.tooLong") : null} rows={3} />
    </StaffConfirm>
  );
}
