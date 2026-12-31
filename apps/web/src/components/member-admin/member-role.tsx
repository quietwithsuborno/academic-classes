"use client";

import { type ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffNote } from "@/components/staff/staff-note";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { MemberDetails, MemberRole } from "@/lib/api/staff-types";
import { resultOf } from "@/lib/member-form";
import { extraPermissions } from "@/lib/member-permissions";
import { RolePicker } from "./role-picker";

type Props = {
  member: Pick<MemberDetails, "id" | "name" | "staffRole" | "permissions">;
  /** Teacher-এর কোর্সের নাম; null: আনা যায়নি */
  courses: string[] | null;
};

/** "Role বদলান" (ST-B13) */
export function ChangeRoleButton({ member, courses }: Props) {
  const t = useTranslations("MemberAdmin.role");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          // Switch চাপলে page নতুন করে আসে না; dialog-এ কয়টা কাজ বন্ধ হবে তা যেন এখনকার হয়
          router.refresh();
        }}
        className={outlineButton}
      >
        {t("change")}
      </button>
      {open && <RoleDialog member={member} courses={courses} onClose={() => setOpen(false)} />}
    </>
  );
}

const firstChoice: Record<MemberRole, MemberRole> = { superAdmin: "subAdmin", subAdmin: "teacher", teacher: "editor", editor: "teacher" };

function RoleDialog({ member: { id, name, staffRole, permissions }, courses, onClose }: Props & { onClose: () => void }) {
  const t = useTranslations("MemberAdmin.role");
  const ta = useTranslations("Admin");
  const add = useTranslations("MemberAdmin.add");
  const roleName = useTranslations("Staff.roles");
  const router = useRouter();
  const [picked, setPicked] = useState(firstChoice[staffRole]);
  // এর মাঝে আরেকজন ঠিক এই role-টাই দিয়ে ফেললে
  const role = picked === staffRole ? firstChoice[staffRole] : picked;
  const extra = extraPermissions(permissions);
  const bold = { b: (text: ReactNode) => <b>{text}</b> };

  const change = async () => {
    const answer = await ask<unknown>(api.PUT("/api/v1/users/{id}/staff-role", { params: { path: { id } }, body: { role }, signal: answerTime() }));
    if (answer.ok) showQbToast(add("made", { name, role: roleName(role) }));
    if (answer.ok || answer.reached) router.refresh();
    return answer.ok ? null : ta(`results.${resultOf(answer)}`);
  };

  return (
    <StaffConfirm
      title={t("title", { name })}
      confirmLabel={add("make", { name, role: roleName(role) })}
      cancelLabel={ta("cancel")}
      onConfirm={change}
      onClose={onClose}
    >
      <p>{t("now", { name, role: roleName(staffRole) })}</p>
      <RolePicker value={role} except={staffRole} onChange={setPicked} />
      <StaffNote>
        <p>
          {t.rich("ends", { ...bold, name, role: roleName(staffRole) })} {extra > 0 && t("extra", { count: extra })}{" "}
          {staffRole === "teacher" && (!courses ? t("courses") : courses.length > 0 && t("coursesNamed", { count: courses.length, courses: courses.join(", ") }))} {staffRole === "superAdmin" && t("invitations")} {t("loginAgain", { name, role: roleName(role) })}
        </p>
        {role === "superAdmin" && <p className="pt-2">{add.rich("superAdminNote", { ...bold, who: name })}</p>}
      </StaffNote>
    </StaffConfirm>
  );
}
