import type { ReactNode } from "react";
import { BookOpenIcon, LaptopIcon, type LucideIcon, SmartphoneIcon } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { outlineButton } from "@/components/common/buttons";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffLoadFailed } from "@/components/staff/staff-load-failed";
import { StaffNote } from "@/components/staff/staff-note";
import { GiveDeviceChanges } from "./student-account";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import type { StudentDetails } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { daysFromToday, formatFullDate, formatRecentMoment } from "@/lib/schedule-format";

const bold = { b: (text: ReactNode) => <b>{text}</b> };

function Row({ icon: Icon, title, detail }: { icon: LucideIcon; title: string; detail: string }) {
  return (
    <li className="flex min-h-[60px] items-center gap-3.5 py-2">
      <Icon aria-hidden="true" className="size-6 shrink-0" strokeWidth={1.7} />
      <span className="min-w-0 text-[15px] wrap-anywhere">
        <b className="block">{title}</b>
        <span className="block text-sm text-muted-foreground">{detail}</span>
      </span>
    </li>
  );
}

/** "[নাম]-এর কোর্স" (SU-B09, B10): চলমানগুলো আগে, শেষ হওয়াগুলো নিচে */
export async function StudentCourses({ student: { name, email, study }, canSeePayments }: { student: StudentDetails; canSeePayments: boolean }) {
  const [t, rawLocale] = await Promise.all([getTranslations("StudentAdmin.courses"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const courses = study && [...study.courses.filter(({ isOpen }) => isOpen), ...study.courses.filter(({ isOpen }) => !isOpen)];
  return (
    <StaffCard
      title={t("title", { name })}
      action={
        canSeePayments && (
          <Link href={`${routes.staffPaymentsDone}?${new URLSearchParams({ search: email, period: "all" })}`} className={outlineButton}>
            {t("payments")}
          </Link>
        )
      }
    >
      {!courses ? (
        <StaffLoadFailed />
      ) : courses.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{t("none", { name })}</p>
      ) : (
        <ul className="divide-y border-t">
          {courses.map(({ id, title, grade, since, lastDay, isOpen }) => (
            <Row
              key={id}
              icon={BookOpenIcon}
              title={localize(title, locale)}
              detail={[
                localize(grade.name, locale),
                t("since", { date: formatFullDate(since, locale) }),
                // শেষ দিন না থাকলে, বা এখনো না এলে, কোর্সটা মেয়াদের আগেই ফেরত নেওয়া
                !isOpen && (lastDay && daysFromToday(lastDay) < 0 ? t("ended", { date: formatFullDate(lastDay, locale) }) : t("takenBack")),
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </ul>
      )}
    </StaffCard>
  );
}

/** "[নাম]-এর device" (SU-B11) */
export async function StudentDevices({ student: { id, name, devices, changes } }: { student: StudentDetails }) {
  const [t, device, rawLocale] = await Promise.all([getTranslations("StudentAdmin.devices"), getTranslations("DeviceLimit"), getLocale()]);
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  return (
    <StaffCard title={t("title", { name })}>
      {devices.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">{t("none", { name })}</p>
      ) : (
        <ul className="divide-y border-t">
          {devices.map(({ id, kind, os, browser, lastUsedAt }) => (
            <Row
              key={id}
              icon={kind === "phone" ? SmartphoneIcon : LaptopIcon}
              title={device("deviceName", { device: device(kind, { os }), browser })}
              detail={device("lastUsed", { time: formatRecentMoment(lastUsedAt, locale) })}
            />
          ))}
        </ul>
      )}
      {changes &&
        (changes.left > 0 ? (
          <p className="text-[15px]">{t.rich("left", { ...bold, name, count: changes.left })}</p>
        ) : (
          <StaffNote>{t.rich("noneLeft", { ...bold, name, limit: changes.limit })}</StaffNote>
        ))}
      <GiveDeviceChanges student={{ id, name }} isUrgent={changes?.left === 0} />
    </StaffCard>
  );
}
