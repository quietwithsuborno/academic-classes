import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { ClockIcon, LockIcon } from "lucide-react";
import { localize } from "@/lib/localized";
import { formatMonthYear } from "@/lib/schedule-format";
import type { LoadedCourse } from "./load-course";

/** D-09-এর উপরের box: শুধু button-এর অংশ (`children`); কোর্সের নাম screen reader-এর জন্য লুকানো h1-এ (D-197)।
 *  D-11-এ আগে tag, নাম আর পুরো কোর্সের অগ্রগতির box ছিল — developer-এর কথায় বাদ (D-200), সেখানে শুধু লুকানো h1। */
export function CourseHeader({ data, children }: { data: LoadedCourse; children?: ReactNode }) {
  const { course, locale } = data;
  return (
    <section aria-labelledby="course-title" className="flex flex-col gap-3 rounded-[10px] border bg-card p-3.5 lg:p-5">
      <h1 id="course-title" className="sr-only">
        {localize(course.title, locale)}
      </h1>
      {children}
    </section>
  );
}

/** পুরোনো কোর্স বা পেমেন্ট যাচাই চলার banner (CC-B08, CC-B09); চলমান কোর্সে কিছু না */
export async function CourseBanner({ data }: { data: LoadedCourse }) {
  const { learning, locale } = data;
  if (learning.access === "active") return null;
  const t = await getTranslations("CourseLearn.banner");
  const ended = learning.endsAt && t("ended", { date: formatMonthYear(learning.endsAt, locale) });
  const rest =
    learning.access === "payment-pending"
      ? t("paymentPending")
      : learning.access === "expired"
        ? t("expired")
        : learning.watchUntil && t("watchUntil", { date: formatMonthYear(learning.watchUntil, locale) });
  const Icon = learning.access === "expired" ? LockIcon : ClockIcon;
  return (
    <p className="flex items-start gap-2.5 rounded-[10px] bg-muted px-4 py-3 text-[15px] font-semibold">
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <span>{[ended, rest].filter(Boolean).join(" ")}</span>
    </p>
  );
}
