import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { ArrowRightIcon, ChevronLeftIcon, FileTextIcon, MegaphoneIcon, SearchXIcon } from "lucide-react";
import { MarkReadOnView } from "@/components/notifications/mark-read-on-view";
import { focusRing } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { routes, siteConfig } from "@/config/site";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatFileSize } from "@/lib/format";
import { localize } from "@/lib/localized";
import { requireDemoStudent } from "@/lib/mock-data/auth";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getMockNotification } from "@/lib/mock-data/notifications";
import { formatClock, formatDateTime } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const t = await getTranslations("Notifications.notice");
  await connection();
  const item = await getMockNotification(id);
  const locale = await getCurrentLocale();
  return { title: `${item?.notice ? localize(item.title, locale) : t("metaTitle")} | ${siteConfig.name}` };
}

// Login আর পড়া-চিহ্ন cookie দেখে (D-142)
export const instant = false;

// D-13-এর ভেতরে একটা নোটিশ পুরোটা (আগের D-14, canvas D14-Notice / D14-Gone): শিরোনাম, জরুরি, কে দিয়েছেন,
// কোর্স · সময় · বদলানো হলে কখন, পুরো লেখা, link, ছবি, ফাইল। না থাকলে বা অন্য কোর্সের হলে "নোটিশটা আর নেই"।
export default async function NoticePage({ params }: Props) {
  await requireDemoStudent();
  // সময় বাংলাদেশে, এখনকার mock data (D-96)
  await connection();
  const { id } = await params;
  const locale = await getCurrentLocale();
  const t = await getTranslations("Notifications");
  const item = await getMockNotification(id);

  const back = (
    <Link
      href={routes.notifications}
      className={cn("flex min-h-11 w-fit items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground", focusRing)}
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4" />
      {t("notice.back")}
    </Link>
  );

  if (!item?.notice) {
    return (
      <div className="flex max-w-[760px] flex-col gap-3">
        {back}
        <div className="flex flex-col items-center gap-2 rounded-[10px] border border-dashed px-4 py-12 text-center text-[15px] text-muted-foreground">
          <SearchXIcon aria-hidden="true" className="size-8" />
          <h1 className="text-lg font-bold text-foreground">{t("notice.goneTitle")}</h1>
          <p>{t("notice.goneText")}</p>
          <Link href={routes.notifications} className={cn(outlineButtonLg, "mt-2 px-5")}>
            {t("notice.goneCta")}
          </Link>
        </div>
      </div>
    );
  }

  const notice = item.notice;
  const author = notice.author;
  const authorName = author.kind === "admin" ? t("admin") : localize(author.teacherName, locale);
  const course = author.kind === "admin" ? undefined : getMockCourses().find((entry) => entry.slug === author.courseSlug);
  const meta = [
    course ? localize(course.title, locale) : t("forEveryone"),
    formatDateTime(item.createdAt, locale),
    notice.editedAt ? t("notice.edited", { time: formatClock(notice.editedAt, locale) }) : null,
  ].filter(Boolean);

  return (
    <div className="flex max-w-[760px] flex-col gap-3">
      {!item.read && <MarkReadOnView id={item.id} />}
      {back}
      <article className="flex flex-col gap-4 rounded-[10px] border bg-card p-4 md:p-6">
        <header className="flex flex-col gap-3">
          {notice.urgent && (
            <span className="w-fit rounded-full bg-primary px-2.5 text-xs leading-6 font-semibold text-primary-foreground">
              {t("urgent")}
            </span>
          )}
          <h1 className="text-[22px] leading-snug font-bold lg:text-[26px]">{localize(item.title, locale)}</h1>
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
              <MegaphoneIcon aria-hidden="true" className="size-[18px]" />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="text-[15px] font-semibold">{authorName}</span>
              <span className="text-[13px] text-muted-foreground">{meta.join(" · ")}</span>
            </div>
          </div>
        </header>

        <p className="text-base leading-relaxed whitespace-pre-line">{localize(notice.body, locale)}</p>

        {notice.links.length > 0 && (
          <ul className="flex flex-col gap-1">
            {notice.links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={cn("inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary underline-offset-4 hover:underline", focusRing)}>
                  {localize(link.label, locale)}
                  <ArrowRightIcon aria-hidden="true" className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {notice.imageUrl && (
          <Image
            src={notice.imageUrl}
            alt={t("notice.imageAlt")}
            width={1200}
            height={675}
            sizes="(min-width: 1024px) 712px, 100vw"
            className="aspect-video w-full rounded-lg border object-cover"
          />
        )}

        {notice.file && (
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
              <FileTextIcon aria-hidden="true" className="size-5" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold">{notice.file.name}</span>
              <span className="text-xs text-muted-foreground">{formatFileSize(notice.file.sizeBytes, locale)}</span>
            </div>
            <a
              href={notice.file.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("notice.openFile", { name: notice.file.name })}
              className={cn(filledButtonLg, "min-h-11 shrink-0 px-5 text-sm")}
            >
              {t("notice.open")}
            </a>
          </div>
        )}
      </article>
    </div>
  );
}
