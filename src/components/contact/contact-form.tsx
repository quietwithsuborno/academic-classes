"use client";

import { useId, useRef, useState, useTransition, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AlertCircleIcon, CheckCircle2Icon, LoaderCircleIcon } from "lucide-react";
import { focusRing } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { CONTACT_TOPICS, validateContact, type ContactErrors, type ContactField, type ContactInput } from "@/lib/contact-validation";
import { mockSendContact } from "@/lib/mock-data/contact-actions";
import type { ContactTopic } from "@/lib/types";
import { cn } from "@/lib/utils";

type Labels = {
  title: string;
  prefilled: string;
  name: string;
  namePlaceholder: string;
  mobile: string;
  mobilePlaceholder: string;
  topic: string;
  topics: Record<ContactTopic, string>;
  message: string;
  messagePlaceholder: string;
  errors: Record<ContactField, string>;
  send: string;
  sending: string;
  resend: string;
  /** "তথ্য শুধু উত্তর দেওয়ার জন্য রাখা হয়। গোপনীয়তা নীতি" (link সহ, server-এ তৈরি) */
  privacy: ReactNode;
  /** "পাঠানো যায়নি…" (WhatsApp link সহ) */
  failed: ReactNode;
  sentTitle: string;
  another: string;
};

type Props = {
  /** লগইন করা থাকলে প্রোফাইল থেকে (spec "লগইন করা থাকলে") */
  initialName: string;
  initialMobile: string;
  labels: Labels;
};

type Status = { type: "idle" } | { type: "failed" } | { type: "sent"; text: string };

const fieldOrder: ContactField[] = ["name", "mobile", "topic", "message"];

// P-17 বার্তা পাঠান (wireframe 29–38): নাম, মোবাইল, কী নিয়ে (chip), বার্তা।
// - "পাঠান" চাপলে যাচাই; ভুল ঘরের নিচে লাল লেখা, focus প্রথম ভুল ঘরে।
// - পাঠানো না গেলে লেখা থাকে, উপরে বার্তা আর button "আবার পাঠান"।
// - পাঠানো হলে form-এর জায়গায় "আপনার বার্তা পেয়েছি"; "আরেকটা বার্তা লিখুন" চাপলে আবার form।
export function ContactForm({ initialName, initialMobile, labels }: Props) {
  const empty: ContactInput = { name: initialName, mobile: initialMobile, topic: "", message: "" };
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<Status>({ type: "idle" });
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const prefilled = initialName !== "" || initialMobile !== "";

  function update(field: ContactField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    // ঠিক করা শুরু করলে সেই ঘরের লাল লেখা সরে
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function focusFirstError(found: ContactErrors) {
    const first = fieldOrder.find((field) => found[field]);
    if (!first) return;
    formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`)?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validateContact(values);
    if (Object.keys(found).length > 0) {
      flushSync(() => setErrors(found));
      focusFirstError(found);
      return;
    }
    startTransition(async () => {
      const result = await mockSendContact(values);
      if (result.status === "invalid") {
        flushSync(() => setErrors(result.errors));
        focusFirstError(result.errors);
      } else if (result.status === "failed") {
        flushSync(() => setStatus({ type: "failed" }));
        resultRef.current?.focus();
      } else {
        flushSync(() => setStatus({ type: "sent", text: result.sentText }));
        resultRef.current?.focus();
      }
    });
  }

  function writeAnother() {
    flushSync(() => {
      setValues(empty);
      setErrors({});
      setStatus({ type: "idle" });
    });
    formRef.current?.querySelector<HTMLElement>('[data-field="name"]')?.focus();
  }

  const inputClass = (invalid: boolean) =>
    cn(
      "w-full rounded-lg border bg-card px-3.5 text-base placeholder:text-muted-foreground",
      invalid ? "border-destructive" : "border-input",
      focusRing
    );

  const errorText = (field: ContactField) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="mt-1.5 flex items-center gap-1.5 text-sm text-destructive">
        <AlertCircleIcon aria-hidden="true" className="size-4 shrink-0" />
        {labels.errors[field]}
      </p>
    ) : null;

  const describedBy = (field: ContactField) => (errors[field] ? `${id}-${field}-error` : undefined);

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-[10px] border bg-card p-4 sm:p-5 lg:p-6">
      <h2 id={`${id}-title`} className="mb-4 text-lg font-bold lg:text-xl">
        {labels.title}
      </h2>

      {status.type === "sent" ? (
        <div ref={resultRef} tabIndex={-1} role="status" className="flex scroll-mt-24 flex-col items-center gap-2 py-8 text-center outline-none">
          <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-success/10 text-success dark:bg-success/15">
            <CheckCircle2Icon aria-hidden="true" className="size-7" />
          </span>
          <p className="text-lg font-bold">{labels.sentTitle}</p>
          <p className="text-muted-foreground">{status.text}</p>
          <button type="button" onClick={writeAnother} className={cn(outlineButtonLg, "mt-3")}>
            {labels.another}
          </button>
        </div>
      ) : (
        <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-4">
          {prefilled && <p className="rounded-lg bg-muted px-3.5 py-2.5 text-sm">{labels.prefilled}</p>}
          {status.type === "failed" && (
            <div
              ref={resultRef}
              tabIndex={-1}
              role="alert"
              className="flex scroll-mt-24 gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm outline-none"
            >
              <AlertCircleIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
              <p>{labels.failed}</p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor={`${id}-name`} className="mb-1.5 block font-semibold">
                {labels.name}
              </label>
              <input
                id={`${id}-name`}
                data-field="name"
                name="name"
                autoComplete="name"
                value={values.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder={labels.namePlaceholder}
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={describedBy("name")}
                className={cn(inputClass(!!errors.name), "h-12")}
              />
              {errorText("name")}
            </div>
            <div>
              <label htmlFor={`${id}-mobile`} className="mb-1.5 block font-semibold">
                {labels.mobile}
              </label>
              <input
                id={`${id}-mobile`}
                data-field="mobile"
                name="mobile"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={values.mobile}
                onChange={(event) => update("mobile", event.target.value)}
                placeholder={labels.mobilePlaceholder}
                aria-invalid={errors.mobile ? true : undefined}
                aria-describedby={describedBy("mobile")}
                className={cn(inputClass(!!errors.mobile), "h-12")}
              />
              {errorText("mobile")}
            </div>
          </div>

          <div>
            <p id={`${id}-topic`} className="mb-1.5 font-semibold">
              {labels.topic}
            </p>
            <div
              role="radiogroup"
              aria-labelledby={`${id}-topic`}
              aria-invalid={errors.topic ? true : undefined}
              aria-describedby={describedBy("topic")}
              className="flex flex-wrap gap-2"
            >
              {CONTACT_TOPICS.map((topic, index) => {
                const checked = values.topic === topic;
                return (
                  <label
                    key={topic}
                    className={cn(
                      "relative flex h-11 cursor-pointer items-center rounded-lg border-[1.5px] px-4 text-[15px] transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
                      checked
                        ? "border-primary bg-primary font-semibold text-primary-foreground"
                        : errors.topic
                          ? "border-destructive bg-card"
                          : "border-input bg-card hover:border-primary hover:text-primary"
                    )}
                  >
                    <input
                      type="radio"
                      name="topic"
                      value={topic}
                      checked={checked}
                      // ভুল থাকলে focus প্রথম chip-এ
                      data-field={index === 0 ? "topic" : undefined}
                      onChange={() => update("topic", topic)}
                      className="sr-only"
                    />
                    {labels.topics[topic]}
                  </label>
                );
              })}
            </div>
            {errorText("topic")}
          </div>

          <div>
            <label htmlFor={`${id}-message`} className="mb-1.5 block font-semibold">
              {labels.message}
            </label>
            <textarea
              id={`${id}-message`}
              data-field="message"
              name="message"
              rows={5}
              value={values.message}
              onChange={(event) => update("message", event.target.value)}
              placeholder={labels.messagePlaceholder}
              aria-invalid={errors.message ? true : undefined}
              aria-describedby={describedBy("message")}
              className={cn(inputClass(!!errors.message), "min-h-32 resize-y py-3")}
            />
            {errorText("message")}
          </div>

          <button type="submit" disabled={isPending} className={cn(filledButtonLg, "w-full")}>
            {isPending && <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />}
            {isPending ? labels.sending : status.type === "failed" ? labels.resend : labels.send}
          </button>
          <p className="text-sm text-muted-foreground">{labels.privacy}</p>
        </form>
      )}
    </section>
  );
}
