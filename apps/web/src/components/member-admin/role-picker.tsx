"use client";

import { useTranslations } from "next-intl";
import type { MemberRole } from "@/lib/api/staff-types";

const order: MemberRole[] = ["editor", "teacher", "subAdmin", "superAdmin"];

/** চারটা role থেকে একটা; `except`: এখনকার role, যেটা বাছার মানে নেই */
export function RolePicker({ value, except, onChange }: { value: MemberRole; except?: MemberRole; onChange: (role: MemberRole) => void }) {
  const t = useTranslations("MemberAdmin.col");
  const role = useTranslations("Staff.roles");
  return (
    <fieldset className="min-w-0">
      <legend className="pb-1.5 text-sm font-semibold">{t("role")}</legend>
      <div className="grid grid-cols-2 gap-2">
        {order.filter((name) => name !== except).map((name) => (
          <label
            key={name}
            className="flex min-h-[50px] cursor-pointer items-center gap-2.5 rounded-2xl border-[1.5px] bg-card px-3.5 text-[15px] font-semibold transition-colors hover:border-primary/40 has-checked:border-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input type="radio" name="role" checked={name === value} onChange={() => onChange(name)} className="size-5 shrink-0 accent-primary outline-none" />
            {role(name)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
