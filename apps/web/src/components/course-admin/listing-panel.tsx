"use client";

import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Popover } from "radix-ui";
import { CourseCard } from "@/components/course/course-card";
import { qbInputClass, QbSelect, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { ImageBox } from "@/components/staff/image-box";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffTextField } from "@/components/staff/staff-field";
import type { ImageUpload } from "@/components/staff/use-image-upload";
import type { Locale } from "@/i18n/config";
import type { StaffGrade } from "@/lib/api/staff-types";
import { type DisplayKey, displayKeys } from "@/lib/course-editor/course-form";
import { deliveryOf } from "@/lib/display";
import { localize } from "@/lib/localized";
import type { SiteDisplay } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ClassChangeDialog } from "./class-change-dialog";
import { ReadinessList, readinessOf, usePriceText } from "./course-readiness";
import { useEditor } from "./editor-context";

// G-23 "পরিচয়": নাম, শ্রেণি, page-এ যা দেখাবে, ছবি। শ্রেণি শুধু খসড়ায় বদলানো যায়।
export function ListingPanel({
  image,
  grades,
  siteDisplay,
}: {
  image: ImageUpload;
  grades: StaffGrade[] | null;
  siteDisplay: SiteDisplay;
}) {
  const t = useTranslations("CourseAdmin.listing");
  const tp = useTranslations("CourseAdmin.problems");
  const ti = useTranslations("CourseAdmin.image");
  const { state, view, edit } = useEditor();
  const { title } = state.form;
  const titleError =
    view.problems.title === "missing" ? tp("title") : view.problems.title ? tp(view.problems.title) : null;

  return (
    <div className="flex flex-col gap-5">
      <StaffCard>
        <div className="grid gap-3.5 md:grid-cols-2">
          <StaffTextField label={t("nameBn")} value={title.bn} onChange={(bn) => edit({ title: { ...title, bn } })} error={titleError} lang="bn" />
          <StaffTextField label={t("nameEn")} value={title.en} onChange={(en) => edit({ title: { ...title, en } })} lang="en" />
          <GradeField grades={grades} />
          <DisplayPicker siteDefault={siteDisplay.course} />
        </div>
        <ImageBox
          image={image}
          url={state.form.imageFileId ? (state.images[state.form.imageFileId]?.url ?? null) : null}
          title={ti("title")}
          hint={ti("hint")}
        />
      </StaffCard>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <StaffCard title={t("cardTitle")}>
          <CardPreview shown={siteDisplay.courseList} />
        </StaffCard>
        {state.course.status === "draft" && (
          <StaffCard title={t("leftTitle")}>
            <ReadinessList withLectures />
            <p className="text-sm text-muted-foreground">{t("leftHint")}</p>
          </StaffCard>
        )}
      </div>
    </div>
  );
}

function GradeField({ grades }: { grades: StaffGrade[] | null }) {
  const t = useTranslations("CourseAdmin.listing");
  const locale = useLocale() as Locale;
  const { state } = useEditor();
  const [next, setNext] = useState<{ id: string; name: string } | null>(null);
  const { grade, status } = state.course;
  if (status !== "draft" || !grades) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
        {t("grade")}
        <p className="flex min-h-11 items-center rounded-[10px] border bg-muted px-3 text-[15px] font-normal">{localize(grade.name, locale)}</p>
      </div>
    );
  }
  const options = grades.map(({ id, name }) => ({ value: id, label: localize(name, locale) }));
  return (
    <>
      <QbSelect
        label={t("grade")}
        // বদলানো শেষ না হওয়া পর্যন্ত আগের শ্রেণিই দেখায়
        value={grade.id}
        onChange={(id) => id !== grade.id && setNext({ id, name: options.find(({ value }) => value === id)?.label ?? "" })}
        options={options}
      />
      {next && <ClassChangeDialog gradeId={next.id} gradeName={next.name} onClose={() => setNext(null)} />}
    </>
  );
}

function DisplayPicker({ siteDefault }: { siteDefault: SiteDisplay["course"] }) {
  const t = useTranslations("CourseAdmin.listing");
  const { state, edit } = useEditor();
  const { display } = state.form;
  const isOn = (key: DisplayKey) => display[key] ?? siteDefault[key];
  const on = displayKeys.filter(isOn).length;
  const total = displayKeys.length;

  const toggle = (key: DisplayKey, next: boolean) => {
    // সাইটের সাধারণ নিয়মের সমান হলে কোর্সে আলাদা কিছু লেখা থাকে না, তাই পরে সাধারণ নিয়ম বদলালে কোর্সও বদলায়
    edit({ display: { ...display, [key]: next === siteDefault[key] ? undefined : next } });
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
      <span id="course-display-label">{t("show")}</span>
      <Popover.Root>
        <Popover.Trigger
          aria-labelledby="course-display-label course-display-count"
          className={cn(qbInputClass, "flex items-center justify-between gap-2 font-normal")}
        >
          <span id="course-display-count">{on === total ? t("showAll", { total }) : t("showCount", { total, on })}</span>
          <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            collisionPadding={16}
            aria-labelledby="course-display-label"
            className="z-40 flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) min-w-[270px] flex-col overflow-y-auto rounded-[10px] border bg-popover px-4 py-2 text-popover-foreground shadow-lg outline-none"
          >
            {displayKeys.map((key) => (
              <QbTick key={key} checked={isOn(key)} onChange={(next) => toggle(key, next)}>
                {t(`display.${key}`)}
              </QbTick>
            ))}
            <p className="border-t pt-2 pb-1 text-sm text-muted-foreground">{t("displayHint")}</p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

/** সাইটের আসল card, এখনকার লেখা দিয়ে; চাপা যায় না */
function CardPreview({ shown }: { shown: SiteDisplay["courseList"] }) {
  const t = useTranslations("CourseAdmin");
  const tc = useTranslations("Courses");
  const td = useTranslations("CourseDetail.delivery");
  const locale = useLocale() as Locale;
  const priceText = usePriceText();
  const editor = useEditor();
  const { state, view } = editor;
  const { title, priceTaka, imageFileId } = view.parts.listing;
  const { lectureCount } = readinessOf(editor);
  const isFree = priceTaka === 0;
  return (
    <div inert className="max-w-[300px]">
      <CourseCard
        detailsLabel={tc("details")}
        imageSizes="300px"
        course={{
          id: state.course.id,
          gradeSlug: "",
          isFree,
          title: localize(title, locale) || t("noName"),
          gradeName: shown.showGradeTag ? localize(state.course.grade.name, locale) : null,
          deliveryText: shown.showDeliveryType ? td(deliveryOf(state.outline.layout)) : null,
          imageUrl: (imageFileId && state.images[imageFileId]?.url) || "",
          href: "",
          badgeText: shown.showPriceBadge ? tc(isFree ? "badgeFree" : "badgePaid") : null,
          priceText: priceTaka === null ? t("listing.cardNoPrice") : priceText(priceTaka),
          meta: shown.showLectureCount && lectureCount > 0 ? [tc("lectures", { count: lectureCount })] : [],
        }}
      />
    </div>
  );
}
