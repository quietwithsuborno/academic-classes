"use client";

import { type ReactNode, useState } from "react";
import Image from "next/image";
import { PlusIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { outlineButton } from "@/components/common/buttons";
import { QbSelect } from "@/components/qb-papers/qb-paper-fields";
import { RemoveButton, useRemovable } from "@/components/staff/removable";
import { SortGroup, SortHandle, sortItem, useSortClass } from "@/components/staff/sort";
import { StaffBadge } from "@/components/staff/staff-badge";
import { StaffCard } from "@/components/staff/staff-card";
import { useEnglish, WordsField } from "@/components/staff/words-field";
import type { Locale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { formatDayMonth } from "@/lib/schedule-format";
import { type BannerRow, bannerState, maxBanners, type Placement } from "@/lib/site-editor/home-form";
import type { LocalizedText } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BannerDialog } from "./banner-dialog";
import { TabFrame, type TabProps, useTab } from "./tab-frame";

/** এখন সাইটে থাকা কোর্স; আনা না গেলে null */
export type SiteCourses = { id: string; title: LocalizedText }[] | null;

const placements = ["home", "courseList"] as const satisfies Placement[];

// G-25 "হোম" (AS-B19): banner আর শুরুর লেখা।
export function HomeTab({ saver, courses, today }: TabProps<"home"> & { courses: SiteCourses; today: string }) {
  const t = useTranslations("SiteAdmin.home");
  const { form, problems, errorOf } = useTab("home", saver);
  const [placement, setPlacement] = useState<Placement>("home");
  // সমস্যা অন্য জায়গার banner-এ হলে সেটা দেখানো
  const showProblem = () => {
    const wrong = form.banners.filter(({ id }) => problems[`banner.${id}`]);
    if (wrong.length > 0 && !wrong.some((banner) => banner.placement === placement)) setPlacement(wrong[0].placement);
  };
  const { english, button } = useEnglish([form.eyebrow, form.title, form.highlight, form.subtitle]);
  const words = (field: "eyebrow" | "title" | "highlight" | "subtitle") => ({
    value: form[field],
    onChange: (value: { bn: string; en: string }) => saver.edit({ [field]: value }),
    english,
    error: errorOf(field),
  });

  return (
    <TabFrame tab="home" saver={saver} problems={problems} onProblems={showProblem}>
      <StaffCard title={t("banners")} hint={t("bannersHint")}>
        <QbSelect
          label={t("place")}
          value={placement}
          onChange={(next) => setPlacement(placements.find((one) => one === next) ?? "home")}
          options={placements.map((one) => ({ value: one, label: t(`places.${one}`) }))}
          className="max-w-[320px]"
        />
        <BannerList
          key={placement}
          placement={placement}
          all={form.banners}
          onChange={(banners) => saver.edit({ banners })}
          courses={courses}
          today={today}
          errorOf={errorOf}
        />
      </StaffCard>
      <StaffCard title={t("start")} hint={t("startHint")}>
        <WordsField label={t("eyebrow")} {...words("eyebrow")} />
        <WordsField label={t("heroTitle")} {...words("title")} />
        <WordsField label={t("highlight")} hint={t("highlightHint")} {...words("highlight")} />
        <WordsField label={t("subtitle")} rows={3} {...words("subtitle")} />
        {button}
      </StaffCard>
    </TabFrame>
  );
}

function BannerList({
  placement,
  all,
  onChange,
  courses,
  today,
  errorOf,
}: {
  placement: Placement;
  all: BannerRow[];
  onChange: (banners: BannerRow[]) => void;
  courses: SiteCourses;
  today: string;
  errorOf: (field: string) => string | null;
}) {
  const t = useTranslations("SiteAdmin.home");
  const locale = useLocale() as Locale;
  const [editing, setEditing] = useState<BannerRow | "new" | null>(null);
  const banners = all.filter((banner) => banner.placement === placement);
  // ক্রম শুধু একই জায়গার banner-এর মধ্যে, তাই অন্য জায়গারগুলো আগে থাকলেও কিছু বদলায় না
  const change = (next: BannerRow[]) => onChange([...all.filter((banner) => banner.placement !== placement), ...next]);
  const { remove, notice } = useRemovable(banners, change, () => false, t("removed"));
  const courseIds = courses && courses.map(({ id }) => id);
  const nameOf = ({ courseId, alt }: BannerRow) => {
    if (!courseId) return alt.trim() || t("noWords");
    const course = courses?.find(({ id }) => id === courseId);
    return course ? localize(course.title, locale) : t("unknownCourse");
  };
  const move = (id: string, to: number) => {
    const from = banners.findIndex((banner) => banner.id === id);
    if (from >= 0 && from !== to) change(banners.toSpliced(from, 1).toSpliced(to, 0, banners[from]));
  };

  return (
    <>
      {banners.length === 0 && <p className="text-[15px] text-muted-foreground">{t("none")}</p>}
      <SortGroup
        kind="banner"
        onMove={(id, { index }) => move(id, index)}
        onStep={(id, by) => {
          const to = banners.findIndex((banner) => banner.id === id) + by;
          if (to < 0 || to >= banners.length) return null;
          move(id, to);
          return t("moved", { place: to + 1, total: banners.length });
        }}
      >
        <ul className="divide-y empty:hidden">
          {banners.map((banner) => {
            const state = bannerState(banner, today, courseIds);
            const date = banner.lastDay && formatDayMonth(banner.lastDay, locale);
            const details = [
              date && t(state === "over" ? "over" : "until", { date }),
              banner.courseId && t(state === "noCourse" ? "lostCourse" : "withCourse"),
            ].filter(Boolean);
            return (
              <BannerItem
                key={banner.id}
                banner={banner}
                name={nameOf(banner)}
                details={details.join(" · ")}
                error={errorOf(`banner.${banner.id}`)}
                badge={<StaffBadge on={state === "shown"}>{t(`state.${state}`)}</StaffBadge>}
                sortable={banners.length > 1}
                onEdit={() => setEditing(banner)}
                onRemove={() => remove(banner.id)}
              />
            );
          })}
        </ul>
      </SortGroup>
      {notice}
      <button type="button" disabled={all.length >= maxBanners} onClick={() => setEditing("new")} className={cn(outlineButton, "self-start")}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("add")}
      </button>
      {editing && (
        <BannerDialog
          banner={editing === "new" ? null : editing}
          placement={placement}
          courses={courses}
          usedImages={all.filter((banner) => banner !== editing).map(({ image }) => image.id)}
          onDone={(banner) => {
            change(editing === "new" ? [...banners, banner] : banners.map((one) => (one.id === editing.id ? banner : one)));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function BannerItem({
  banner,
  name,
  details,
  error,
  badge,
  sortable,
  onEdit,
  onRemove,
}: {
  banner: BannerRow;
  name: string;
  details: string;
  error: string | null;
  badge: ReactNode;
  sortable: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const t = useTranslations("SiteAdmin.home");
  const sortClass = useSortClass("banner", banner.id);
  return (
    <li {...sortItem("banner", "banners", banner.id)} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 bg-card py-3 text-[15px]", sortClass)}>
      {sortable && <SortHandle kind="banner" itemKey={banner.id} label={t("handle", { name })} />}
      <span className="relative h-[54px] w-24 shrink-0 overflow-hidden rounded-lg border bg-muted">
        <Image src={banner.image.url} alt="" fill sizes="96px" className="object-cover" />
      </span>
      <span className="min-w-0 flex-[1_1_180px] break-words">
        <b className="block font-semibold">{name}</b>
        {details && <span className="block text-sm text-muted-foreground">{details}</span>}
        {error && <span className="block text-sm font-medium text-destructive">{error}</span>}
      </span>
      <span className="ml-auto flex items-center gap-2">
        {badge}
        <button type="button" onClick={onEdit} aria-label={t("editBanner", { name })} className={outlineButton}>
          {t("edit")}
        </button>
        <RemoveButton label={t("remove", { name })} onClick={onRemove} />
      </span>
    </li>
  );
}
