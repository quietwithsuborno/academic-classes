"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { qbInputClass, QbSelect, QbTick } from "@/components/qb-papers/qb-paper-fields";
import { ImageBox } from "@/components/staff/image-box";
import { StaffTextField } from "@/components/staff/staff-field";
import { useImageUpload } from "@/components/staff/use-image-upload";
import type { Locale } from "@/i18n/config";
import type { StoredImage } from "@/lib/api/staff-types";
import { localize } from "@/lib/localized";
import { type BannerRow, bannerProblems, type Placement } from "@/lib/site-editor/home-form";
import { cn } from "@/lib/utils";
import type { SiteCourses } from "./home-tab";

const OTHER = "other";

// G-25 একটা banner। "হয়ে গেছে" চাপলে তালিকায় বসে; সাইটে যায় ট্যাবের "সাইটে দিন"-এ।
export function BannerDialog({
  banner,
  placement,
  courses,
  usedImages,
  onDone,
  onClose,
}: {
  /** নতুন হলে null */
  banner: BannerRow | null;
  placement: Placement;
  courses: SiteCourses;
  /** অন্য banner-এর ছবি */
  usedImages: string[];
  onDone: (banner: BannerRow) => void;
  onClose: () => void;
}) {
  const t = useTranslations("SiteAdmin.home");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const [image, setImage] = useState<StoredImage | null>(banner?.image ?? null);
  const [courseId, setCourseId] = useState<string | null>(banner ? banner.courseId : (courses?.[0]?.id ?? null));
  const [alt, setAlt] = useState(banner?.alt ?? "");
  const [href, setHref] = useState(banner?.href ?? "");
  const [lastDay, setLastDay] = useState(banner?.lastDay ?? "");
  const [isHidden, setIsHidden] = useState(banner?.isHidden ?? false);
  const [isChecked, setIsChecked] = useState(false);
  const upload = useImageUpload({ purpose: "banner", currentId: () => image?.id ?? null, setImage });
  const problems = bannerProblems({ courseId, alt, href });
  const isUsed = image !== null && usedImages.includes(image.id);
  const errorOf = (problem: (typeof problems)["alt"]) => (isChecked && problem ? ta(`problems.${problem}`) : null);

  const options = [
    // আগে বাছা কোর্সটা এখন সাইটে না থাকলেও বাছা থাকে
    ...(courseId && !courses?.some(({ id }) => id === courseId) ? [{ value: courseId, label: t("unknownCourse") }] : []),
    ...(courses ?? []).map(({ id, title }) => ({ value: id, label: localize(title, locale) })),
    { value: OTHER, label: t("otherLink") },
  ];
  const done = () => {
    setIsChecked(true);
    if (!image || isUsed || upload.upload.state === "uploading" || problems.alt || problems.href) return;
    onDone({ id: image.id, placement, image, courseId, alt, href, lastDay, isHidden });
  };

  return (
    <QbAiDialog open onClose={onClose} title={t(banner ? "dialogEdit" : "dialogNew")} closeLabel={ta("close")}>
      <div className="flex flex-col gap-1.5">
        <ImageBox image={upload} url={image?.url ?? null} title={t("image")} hint={t("imageHint")} />
        {isChecked && (!image || isUsed) && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(isUsed ? "sameImage" : "imageNeeded")}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <QbSelect label={t("course")} value={courseId ?? OTHER} onChange={(id) => setCourseId(id === OTHER ? null : id)} options={options} />
        <p className="text-sm text-muted-foreground">{t(courses ? "courseHint" : "coursesFailed")}</p>
      </div>
      {!courseId && (
        <>
          <StaffTextField label={t("href")} value={href} onChange={setHref} hint={t("hrefHint")} error={errorOf(problems.href)} inputMode="url" />
          <StaffTextField label={t("alt")} value={alt} onChange={setAlt} hint={t("altHint")} error={errorOf(problems.alt)} lang="bn" />
        </>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        {t("lastDay")}
        <input
          type="date"
          min="2020-01-01"
          max="2099-12-31"
          value={lastDay}
          onChange={(event) => setLastDay(event.target.value)}
          className={cn(qbInputClass, "max-w-[240px] font-normal")}
        />
        <span className="font-normal text-muted-foreground">{t("lastDayHint")}</span>
      </label>
      <QbTick checked={!isHidden} onChange={(shown) => setIsHidden(!shown)}>
        {t("show")}
      </QbTick>
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        <button type="button" disabled={upload.upload.state === "uploading"} onClick={done} className={filledButton}>
          {t("done")}
        </button>
      </div>
    </QbAiDialog>
  );
}
