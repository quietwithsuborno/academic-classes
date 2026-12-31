"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffSwitch } from "@/components/staff/staff-switch";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { MemberDetails } from "@/lib/api/staff-types";
import { resultOf } from "@/lib/member-form";
import { groupSwitches, type PermissionName, readSwitches } from "@/lib/member-permissions";
import { tellHistory } from "./member-history";

/** "কী কী করতে পারবেন" (ST-B10, ST-B11): চাপলেই জমা, Save নেই */
export function MemberSwitches({ member: { id, name, staffRole, permissions } }: { member: Pick<MemberDetails, "id" | "name" | "staffRole" | "permissions"> }) {
  const t = useTranslations("MemberAdmin.switches");
  const role = useTranslations("Staff.roles");
  const ta = useTranslations("Admin");
  const router = useRouter();
  /** `isNews`: এর কারণেই নতুন তালিকা আনা হচ্ছে, তাই সেটা এলেও লেখাটা থাকবে */
  const [error, setError] = useState<{ text: string; isNews: boolean } | null>(null);
  // Server থেকে নতুন তালিকা এলে সেটাই ঠিক, আর আগের না হওয়ার লেখা তখন পুরোনো
  const [seen, setSeen] = useState(permissions);
  const [saved, setSaved] = useState(() => readSwitches(permissions, staffRole));
  if (seen !== permissions) {
    setSeen(permissions);
    setSaved(readSwitches(permissions, staffRole));
    setError(error?.isNews ? { ...error, isNews: false } : null);
  }
  /** চাপা হয়েছে, API-র উত্তর এখনো আসেনি */
  const [waiting, setWaiting] = useState<Partial<Record<PermissionName, boolean>>>({});

  const switches = saved.map((one) => ({ ...one, allowed: waiting[one.name] ?? one.allowed }));
  const different = switches.filter(({ allowed, usual }) => allowed !== usual);
  const roleStartsWithSome = switches.some(({ usual }) => usual);

  const change = async (permission: PermissionName, allowed: boolean) => {
    if (waiting[permission] !== undefined) return;
    setError(null);
    setWaiting((now) => ({ ...now, [permission]: allowed }));
    const answer = await ask<unknown>(
      api.PUT("/api/v1/users/{id}/permissions/{permission}", {
        params: { path: { id, permission } },
        body: { setting: allowed ? "on" : "off" },
        signal: answerTime(),
      }),
    );
    if (answer.ok) setSaved((now) => now.map((one) => (one.name === permission ? { ...one, allowed } : one)));
    setWaiting((now) => ({ ...now, [permission]: undefined }));
    if (answer.ok) return tellHistory();
    // এই role-এ switch-টাই আর নেই: আরেকজন এর মাঝে role বদলেছেন
    const result = answer.code === "VALIDATION" ? "conflict" : resultOf(answer);
    setError({ text: `${t(`names.${permission}`)}: ${ta(`results.${result}`)}`, isNews: answer.reached });
    if (answer.reached) router.refresh();
  };

  return (
    <StaffCard title={t("title", { name })} hint={t("hint")}>
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error.text}
        </p>
      )}
      {/* প্রথম ভাগটা লম্বা, তাই চওড়া পর্দায় সেটা একা একটা কলাম */}
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2 md:grid-rows-[auto_1fr]">
        {groupSwitches(switches).map(({ group, switches }) => (
          <div key={group} className="min-w-0 md:first:row-span-2">
            <h3 id={`switches-${group}`} className="pb-1.5 font-bold">
              {t(`groups.${group}`)}
            </h3>
            <ul aria-labelledby={`switches-${group}`} className="divide-y border-t">
              {switches.map(({ name, allowed }) => (
                <li key={name}>
                  <StaffSwitch checked={allowed} onChange={(next) => void change(name, next)}>
                    {t(`names.${name}`)}
                  </StaffSwitch>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {roleStartsWithSome && different.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t pt-4 text-[15px]">
          <p>{t("different", { role: role(staffRole), name, count: different.length })}</p>
          <button type="button" onClick={() => different.forEach((one) => void change(one.name, one.usual))} className={outlineButton}>
            {t("reset")}
          </button>
        </div>
      )}
    </StaffCard>
  );
}
