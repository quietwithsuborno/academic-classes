"use client";

import { useState } from "react";
import { TriangleAlertIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffCard } from "@/components/staff/staff-card";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import { StaffTextField } from "@/components/staff/staff-field";
import type { Locale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import { formatFullDate } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { ReadinessList, readinessOf, usePriceText } from "./course-readiness";
import { useEditor } from "./editor-context";

type Step = "publish" | "archive" | "discard";

// G-23 "দাম ও প্রকাশ"। কী করা যায় তা কোর্সের অবস্থা ধরে (AS-B05): খসড়া → প্রকাশ বা বাতিল, প্রকাশিত → আর্কাইভ,
// আর্কাইভ → আবার প্রকাশ।
export function PricePanel({ canDiscard }: { canDiscard: boolean }) {
  const t = useTranslations("CourseAdmin.price");
  const tc = useTranslations("CourseAdmin");
  const ta = useTranslations("Admin");
  const locale = useLocale() as Locale;
  const priceText = usePriceText();
  const editor = useEditor();
  const { saver, state, view, explain } = editor;
  const [asking, setAsking] = useState<Step | null>(null);
  const { status, firstPublishedAt } = state.course;
  const { has, isReady } = readinessOf(editor);
  const price = view.parts.listing.priceTaka;

  const run = async (step: Step) => {
    const result = await saver.act(
      ({ course: { id, version } }) => {
        const options = { params: { path: { id } }, body: { version }, signal: answerTime() };
        if (step === "publish") return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/publish", options));
        if (step === "archive") return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/archive", options));
        return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/discard", options));
      },
      // আর্কাইভ করতে নিজের আধা লেখা বাধা না; খসড়ার লেখা জমা না হলে প্রকাশ বা বাতিল না
      { needsSaved: step !== "archive" },
    );
    if (result === "done") showQbToast(tc(`done.${step}`));
    return explain(result);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-5 md:grid-cols-2">
        <PriceCard />
        {status === "draft" && (
          <StaffCard title={t("publishTitle")}>
            <ReadinessList withLectures={false} />
            <Warnings />
            <button type="button" disabled={!isReady} onClick={() => setAsking("publish")} className={cn(filledButton, "self-start")}>
              {isReady ? t("publish") : !has.price && has.image && has.description ? t("firstPrice") : t("first")}
            </button>
            <p className="text-sm text-muted-foreground">{t("publishHint")}</p>
          </StaffCard>
        )}
        {status === "published" && (
          <StaffCard title={t("liveTitle")}>
            {firstPublishedAt && <p className="text-[15px]">{t("liveSince", { date: formatFullDate(firstPublishedAt, locale) })}</p>}
            <p className="text-[15px]">
              <b>{t("archiveIf")}</b> {t("archiveText")}
            </p>
            <button type="button" onClick={() => setAsking("archive")} className={cn(outlineButton, "self-start")}>
              {t("archive")}
            </button>
          </StaffCard>
        )}
        {status === "archived" && (
          <StaffCard title={t("archivedTitle")}>
            <p className="text-[15px]">{t("archivedText")}</p>
            <button type="button" onClick={() => setAsking("publish")} className={cn(filledButton, "self-start")}>
              {t("again")}
            </button>
          </StaffCard>
        )}
      </div>
      {status === "draft" && canDiscard && (
        <StaffCard className="md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold">{t("discardTitle")}</h2>
            <p className="text-sm text-muted-foreground">{t("discardText")}</p>
          </div>
          <button type="button" onClick={() => setAsking("discard")} className={cn(outlineButton, "self-start md:self-auto")}>
            {t("discardTitle")}
          </button>
        </StaffCard>
      )}

      {asking && (
        <StaffConfirm
          title={t(asking === "publish" ? (status === "archived" ? "againAsk" : "publishAsk") : `${asking}Ask`)}
          confirmLabel={t(asking === "publish" ? (status === "archived" ? "again" : "publish") : asking === "archive" ? "archive" : "discardTitle")}
          cancelLabel={ta("cancel")}
          onConfirm={() => run(asking)}
          onClose={() => setAsking(null)}
        >
          {asking === "publish" ? (
            <>
              <p>{t("publishAskText", { price: priceText(status === "archived" ? view.live.listing.priceTaka : price) })}</p>
              {status === "archived" ? view.waiting && <p>{t("againWaiting")}</p> : <p>{t("publishHint")}</p>}
            </>
          ) : (
            <p>{t(asking === "archive" ? "archiveText" : "discardText")}</p>
          )}
        </StaffConfirm>
      )}
    </div>
  );
}

function PriceCard() {
  const t = useTranslations("CourseAdmin.price");
  const tp = useTranslations("CourseAdmin.problems");
  const priceText = usePriceText();
  const { state, view, edit } = useEditor();
  const { isFree, amount } = state.form;
  const next = view.parts.listing.priceTaka;
  const now = view.live.listing.priceTaka;
  const changes = state.course.status !== "draft" && next !== null && next !== now;
  return (
    <StaffCard title={t("title")}>
      <fieldset className="flex min-w-0 flex-col">
        <legend className="sr-only">{t("title")}</legend>
        {[
          { free: false, label: t("paid") },
          { free: true, label: t("free") },
        ].map(({ free, label }) => (
          <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
            <input
              type="radio"
              name="course-price"
              checked={isFree === free}
              onChange={() => edit({ isFree: free })}
              className="size-5 shrink-0 accent-primary"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {!isFree && (
        <StaffTextField
          label={t("amount")}
          value={amount}
          onChange={(value) => edit({ amount: value })}
          placeholder={t("placeholder")}
          hint={t("hint")}
          error={view.problems.price === "price" ? tp("price") : null}
          inputMode="numeric"
        />
      )}
      {changes && <p className="text-[15px]">{t("nowThen", { now: priceText(now), next: priceText(next) })}</p>}
    </StaffCard>
  );
}

/** এগুলো ছাড়াও প্রকাশ করা যায়, শুধু মনে করিয়ে দেওয়া */
function Warnings() {
  const t = useTranslations("CourseAdmin.price");
  const { lectureCount, noVideo, noFree, noDate } = readinessOf(useEditor());
  const warnings =
    lectureCount === 0
      ? [t("noLectures")]
      : [
          noVideo > 0 && t("noVideo", { count: noVideo }),
          noDate > 0 && t("noDate", { count: noDate }),
          noFree && t("noFree"),
        ].filter((text) => typeof text === "string");
  if (warnings.length === 0) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-[10px] border-[1.5px] border-foreground px-3.5 py-3 text-[15px]">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0" />
      <div className="min-w-0">
        <b>{t("warnings")}</b>
        <ul>
          {warnings.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
