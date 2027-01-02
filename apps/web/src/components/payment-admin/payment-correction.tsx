"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { LockIcon, LockOpenIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { StaffTextArea, StaffTextField } from "@/components/staff/staff-field";
import { defaultLocale, isLocale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { answerTime, ask, type StaffErrorCode } from "@/lib/api/staff-call";
import type { CorrectionPreview } from "@/lib/api/staff-types";
import { formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { type CorrectionChoice, correctionOf, readOrderNumber, splitCourses } from "@/lib/payment-correction";
import { PressKeys } from "@/lib/press-keys";
import { cn } from "@/lib/utils";
import { Note, problemOf } from "./payment-check-form";
import type { PaymentRow } from "./payment-rows";

export type Corrected = { title: string; more: string };

type Found = { state: "ok"; preview: CorrectionPreview } | { state: "order"; text: string } | { state: "failed"; text: string };

/** অর্ডারটার জন্যই মানা; নম্বর বদলালে হতে পারে */
const orderProblems = {
  OWN_ORDER: "own",
  NOT_ENOUGH_MONEY: "less",
  ORDER_CLOSED: "closed",
  ALREADY_HAVE_COURSE: "owned",
} as const satisfies Partial<Record<StaffErrorCode, string>>;
/** তালিকা পুরোনো হয়ে গেছে */
const changedCodes: (StaffErrorCode | null)[] = ["STATE_CHANGED", "NOT_FOUND", "NOT_CORRECTABLE", "SECOND_PERSON_NEEDED"];

/**
 * G-27-এর খোলা সারিতে ভুল পেমেন্ট ঠিক করা (PC-B01–B06)। যিনি ঠিক করতে পারেন না তাঁর জন্য কিছু নেই; যিনি নিজে
 * যাচাই করেছেন তাঁর জন্য কারণ।
 */
export function PaymentCorrection({ row, onDone, onChanged }: { row: PaymentRow; onDone: (news: Corrected) => void; onChanged: () => void }) {
  const t = useTranslations("PaymentAdmin.fix");
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  if (row.canCorrect === "no") return null;
  if (row.canCorrect === "secondPerson") return <Note strong>{t("secondPerson")}</Note>;

  // Keyboard আর screen reader যা খুলল বা বন্ধ হলো তার সাথে যায়
  const show = (open: boolean) => {
    flushSync(() => setIsOpen(open));
    (open ? cardRef : buttonRef).current?.focus();
  };
  if (!isOpen)
    return (
      <button ref={buttonRef} type="button" onClick={() => show(true)} className={cn(outlineButton, "self-start py-2 whitespace-normal")}>
        {t(row.fromOrder ? "open" : "openWaiting")}
      </button>
    );
  return <CorrectionCard row={row} cardRef={cardRef} onClose={() => show(false)} onDone={onDone} onChanged={onChanged} />;
}

function CorrectionCard({
  row,
  cardRef,
  onClose,
  onDone,
  onChanged,
}: {
  row: PaymentRow;
  cardRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onDone: (news: Corrected) => void;
  onChanged: () => void;
}) {
  const t = useTranslations("PaymentAdmin.fix");
  const te = useTranslations("PaymentAdmin.errors");
  const ta = useTranslations("Admin");
  const rawLocale = useLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const price = (taka: number) => formatPrice(taka, locale);
  const id = useId();

  const [choice, setChoice] = useState<CorrectionChoice | null>(null);
  const [orderText, setOrderText] = useState("");
  const [checked, setChecked] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<{ key: string; result: Found } | null>(null);
  const [keys] = useState(() => new PressKeys());
  const [isPending, startTransition] = useTransition();

  /** টাকা এখন কোনো অর্ডারে নেই */
  const isWaiting = row.fromOrder === null;
  const toOrder = readOrderNumber(orderText);
  const isSame = toOrder !== null && toOrder === row.fromOrder;
  const request = correctionOf(choice, isSame ? null : toOrder);
  const key = request && JSON.stringify([request, attempt]);
  const result = key !== null && found?.key === key ? found.result : null;
  const preview = result?.state === "ok" ? result.preview : null;

  const orderProblem = (code: StaffErrorCode | null): string | null => {
    const problem = code && code in orderProblems ? orderProblems[code as keyof typeof orderProblems] : null;
    if (problem) return t(`order.${problem}`, { order: toOrder ?? "", taka: row.received });
    return code === "VALIDATION" ? t("order.unknown") : null;
  };
  const look = useEffectEvent(async (isStopped: () => boolean) => {
    if (!request || !key) return;
    const answer = await ask(
      api.POST("/api/v1/staff/receipts/{id}/corrections/preview", { params: { path: { id: row.id } }, body: request, signal: answerTime() }),
    );
    if (isStopped()) return;
    if (answer.ok) return setFound({ key, result: { state: "ok", preview: answer.data } });
    if (changedCodes.includes(answer.code)) return onChanged();
    const text = orderProblem(answer.code);
    setFound({ key, result: text ? { state: "order", text } : { state: "failed", text: te(problemOf(answer)) } });
  });
  // নম্বর লেখা থামলে দেখা হয় কী হবে; বাকি দুটোয় সাথে সাথে
  const wait = choice === "move" ? 400 : 0;
  useEffect(() => {
    if (!key) return;
    let stopped = false;
    const timer = setTimeout(() => void look(() => stopped), wait);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [key, wait]);

  const isTyped = orderText.trim() !== "" && !/^ac-?$/i.test(orderText.trim());
  const orderError =
    choice !== "move" || !isTyped ? null : toOrder === null ? t("order.unknown") : isSame ? t("order.same") : result?.state === "order" ? result.text : null;
  const reason = checked.trim();
  const isReady = preview !== null && reason.length >= 3 && reason.length <= 500;
  const sides = preview && splitCourses(preview);
  const namesOf = (courses: { title: Parameters<typeof localize>[0] }[]) => courses.map(({ title }) => localize(title, locale));

  const save = () => {
    if (!request || !preview || !sides || !isReady) return;
    const body = { ...request, fromOrder: row.fromOrder, checked: reason };
    startTransition(async () => {
      setError(null);
      const answer = await ask(
        api.POST("/api/v1/staff/receipts/{id}/corrections", {
          params: { path: { id: row.id }, header: { "Idempotency-Key": keys.for(body) } },
          body,
          signal: answerTime(),
        }),
      );
      if (answer.ok) {
        const { from, to } = preview;
        const closes = from !== null && sides.closing.length > 0;
        return onDone({
          title: to
            ? t(isWaiting ? "done.place" : "done.move", { taka: price(to.totalTaka), order: to.orderNumber })
            : t(choice === "never" ? "done.never" : "done.unknown", { taka: row.received }),
          more: [
            to && t("done.opens", { name: to.student.name }),
            closes && t("done.closes", { name: from.student.name }),
            to && closes && !row.activating && from.student.id !== to.student.id && t("done.bothTold"),
          ]
            .filter(Boolean)
            .join(" "),
        });
      }
      if (changedCodes.includes(answer.code)) return onChanged();
      // এর মাঝে অন্য অর্ডারটা বদলেছে: আবার দেখলে কারণটা ঘরের নিচে আসে
      if (orderProblem(answer.code)) return setAttempt((current) => current + 1);
      setError(te(problemOf(answer)));
    });
  };

  const options: [value: CorrectionChoice, title: string, text: string][] = isWaiting
    ? [
        ["move", t("options.place"), t("options.placeText")],
        ["never", t("options.never"), t("options.neverText")],
      ]
    : [
        ["move", t("options.move"), t("options.moveText")],
        ["unknown", t("options.unknown"), t("options.unknownText")],
        ["never", t("options.never"), t("options.neverText")],
      ];
  const label =
    choice === null
      ? t("submit.none")
      : choice === "never"
        ? t("submit.never")
        : choice === "unknown"
          ? t("submit.unknown")
          : preview?.to
            ? t(isWaiting ? "submit.place" : "submit.move", { taka: price(preview.to.totalTaka), order: preview.to.orderNumber })
            : t(isWaiting ? "submit.placeEmpty" : "submit.moveEmpty");

  return (
    <section ref={cardRef} tabIndex={-1} aria-labelledby={`${id}-title`} className="unfold clay border bg-card p-4 outline-none md:p-5">
      <form
        className="flex flex-col gap-4.5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={`${id}-title`} className="text-[19px] leading-snug font-bold">
              {t(isWaiting ? "titleWaiting" : "title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("look")}</p>
          </div>
          <button
            type="button"
            aria-label={ta("close")}
            disabled={isPending}
            onClick={onClose}
            className={cn("-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-accent hover:bg-secondary disabled:opacity-60", focusRing)}
          >
            <XIcon aria-hidden="true" className="size-5" />
          </button>
        </div>

        <fieldset disabled={isPending} className="min-w-0">
          <legend className="sr-only">{t("legend")}</legend>
          <div className={cn("grid gap-3", isWaiting ? "@min-[760px]:grid-cols-2" : "@min-[760px]:grid-cols-3")}>
            {options.map(([value, title, text]) => (
              <label
                key={value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border-2 bg-card px-4 py-3.5 text-[15px] transition-colors hover:border-primary/40 has-checked:border-primary has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
              >
                <input
                  type="radio"
                  name={`${id}-choice`}
                  checked={choice === value}
                  onChange={() => {
                    setChoice(value);
                    setError(null);
                  }}
                  className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
                />
                <span className="min-w-0">
                  <b className="font-bold">{title}</b>
                  <br />
                  <span className="text-sm text-muted-foreground">{text}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {choice === "move" && (
          <div aria-live="polite">
            <StaffTextField
              label={t("order.label")}
              value={orderText}
              onChange={(value) => {
                setOrderText(value);
                setError(null);
              }}
              placeholder="AC-"
              className="max-w-[420px]"
              error={orderError}
              hint={request && !result ? t("order.looking") : null}
            />
          </div>
        )}
        <div aria-live="polite" className="flex flex-col gap-4.5 empty:hidden">
          {preview && sides && (preview.from || preview.to) && (
            <div className="grid gap-3 @min-[760px]:grid-cols-2">
              {preview.from && (
                <Side
                  title={t(sides.closing.length > 0 ? "sides.closes" : "sides.staysTitle")}
                  isClosing={sides.closing.length > 0}
                  name={preview.from.student.name}
                  order={preview.from.orderNumber}
                  courses={namesOf(sides.closing)}
                >
                  {sides.staying.length > 0 && <p>{t("sides.stays", { course: namesOf(sides.staying).join(", "), name: preview.from.student.name })}</p>}
                  {sides.closing.length > 0 && !row.activating && <p>{t("sides.told", { course: namesOf(sides.closing).join(", ") })}</p>}
                </Side>
              )}
              {preview.to && (
                <Side
                  title={t("sides.opens")}
                  isClosing={false}
                  name={preview.to.student.name}
                  order={preview.to.orderNumber}
                  courses={namesOf(preview.to.courses)}
                >
                  <p>{t("sides.toldToo")}</p>
                  {preview.to.proof && (
                    <p>{preview.to.proof.transactionId ? t("sides.proofId", { id: preview.to.proof.transactionId }) : t("sides.proof")}</p>
                  )}
                </Side>
              )}
            </div>
          )}
          {preview?.to && preview.leftTaka > 0 && (
            <Note strong>
              <b>{t("left", { order: preview.to.orderNumber, price: price(preview.to.totalTaka), taka: price(preview.leftTaka) })}</b> {t("leftMore")}
            </Note>
          )}
          {preview && choice === "unknown" && <Note>{t("unknownNote", { taka: row.received })}</Note>}
          {preview && choice === "never" && (
            <Note strong>
              <b>{t("neverNote")}</b> {t("neverNoteMore", { id: row.transactionId })}
            </Note>
          )}
        </div>
        {result?.state === "failed" && (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-[15px] font-medium text-destructive">
            {result.text}
            <button type="button" onClick={() => setAttempt((current) => current + 1)} className={outlineButton}>
              {t("lookAgain")}
            </button>
          </div>
        )}
        {preview && (
          <StaffTextArea
            label={t("checked")}
            value={checked}
            onChange={setChecked}
            rows={2}
            hint={t("checkedHint")}
            error={reason.length > 500 ? ta("problems.tooLong") : null}
          />
        )}
        {error && (
          <p role="alert" className="text-[15px] font-medium text-destructive">
            {error}
          </p>
        )}
        <button type="submit" disabled={isPending || !isReady} className={cn(filledButton, "self-end py-2 whitespace-normal")}>
          {label}
        </button>
      </form>
    </section>
  );
}

/** কার কোন কোর্স বন্ধ বা চালু হবে */
function Side({
  title,
  isClosing,
  name,
  order,
  courses,
  children,
}: {
  title: string;
  isClosing: boolean;
  name: string;
  order: string;
  courses: string[];
  children: React.ReactNode;
}) {
  const Icon = isClosing ? LockIcon : LockOpenIcon;
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl border-[1.5px] p-4 text-[15px] wrap-anywhere">
      <h3 className="flex items-center gap-2 font-sans text-base leading-snug font-bold">
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        {title}
      </h3>
      <p>
        <b className="font-bold">{name}</b> <span className="text-muted-foreground">· {order}</span>
      </p>
      {courses.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5">
          {courses.map((course) => (
            <li key={course}>{course}</li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}
