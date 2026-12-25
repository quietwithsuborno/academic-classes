"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { CircleAlertIcon, LockIcon } from "lucide-react";
import {
  ChoiceField,
  TextField,
  type ProfileGradeOption,
  type ProfileGroupOption,
} from "@/components/auth/profile-prompt";
import { filledButton, filledButtonLg, outlineButton, outlineButtonLg } from "@/components/common/buttons";
import { fillText } from "@/lib/fill-text";
import { mockSaveProfile } from "@/lib/mock-data/profile-actions";
import {
  PROFILE_TEXT_FIELDS,
  checkTextField,
  isSameMobile,
  type ProfileError,
  type ProfileTextField,
} from "@/lib/profile-validation";
import type { ProfileField, StudentProfile } from "@/lib/types";
import { cn } from "@/lib/utils";

type InstitutionKind = "school" | "college" | "any";

export type ProfileFormData = {
  initial: StudentProfile;
  /** অভিভাবকের নম্বর আগে দেওয়া, তাই বদলানো যায় না (PF-B05) */
  guardianLocked: boolean;
  email: string;
  grades: ProfileGradeOption[];
  groups: ProfileGroupOption[];
  whatsappHref: string | null;
};

export type ProfileFormLabels = {
  title: string;
  summary: string;
  /** "নিচের {count}টা ঘর ঠিক করো।" */
  summaryCount: string;
  numberLocale: string;
  fullName: string;
  fullNamePlaceholder: string;
  mobile: string;
  guardianMobile: string;
  mobilePlaceholder: string;
  address: string;
  addressPlaceholder: string;
  grade: string;
  group: string;
  institution: Record<InstitutionKind, string>;
  institutionPlaceholder: Record<InstitutionKind, string>;
  guardianLocked: string;
  whatsapp: string;
  gradeHint: string;
  gmail: string;
  gmailHint: string;
  cancel: string;
  save: string;
  saving: string;
  saveFailed: string;
  newTab: string;
  errors: Record<ProfileError, string>;
  leave: { title: string; text: string; stay: string; go: string };
};

type FormValues = Record<ProfileTextField, string> & Pick<StudentProfile, "gradeSlug" | "groupSlug">;
type FieldErrors = Partial<Record<ProfileTextField, ProfileError>>;

function toValues(profile: StudentProfile): FormValues {
  return {
    fullName: profile.fullName ?? "",
    mobile: profile.mobile ?? "",
    guardianMobile: profile.guardianMobile ?? "",
    address: profile.address ?? "",
    gradeSlug: profile.gradeSlug,
    groupSlug: profile.groupSlug,
    institutionName: profile.institutionName ?? "",
  };
}

/** সব ঘর যাচাই (server-এর `mockSaveProfile`-এর একই নিয়ম) */
function findErrors(values: FormValues, guardianLocked: boolean): FieldErrors {
  const found: FieldErrors = {};
  for (const field of PROFILE_TEXT_FIELDS) {
    if (field === "guardianMobile" && guardianLocked) continue;
    const { error } = checkTextField(field, values[field]);
    if (error) found[field] = error;
  }
  if (!found.mobile && !found.guardianMobile) {
    const mobile = checkTextField("mobile", values.mobile).value;
    const guardian = checkTextField("guardianMobile", values.guardianMobile).value;
    if (isSameMobile(mobile, guardian)) found[guardianLocked ? "mobile" : "guardianMobile"] = "sameMobile";
  }
  return found;
}

// D-12 "আমার তথ্য বদলাও" (PF-B03–B06, wireframe 05–08): A-04-এর ঘরগুলোই (একই যাচাই, একই chip), কিন্তু সেভ
// একসাথে "সেভ করো"-তে, ঘর ছাড়লে না। ভুল: ঘর থেকে বের হলে সেই ঘরের নিচে বার্তা; "সেভ করো"-তে সব ঘর, উপরে
// "সেভ হয়নি। নিচের ২টা ঘর ঠিক করো।" আর প্রথম ভুল ঘরে focus। অভিভাবকের নম্বর আর Gmail বদলানো যায় না।
// কিছু বদলে সেভ না করে অন্য page-এ যেতে চাইলে একবার জিজ্ঞেস করে (link-এ চাপলে popup; tab বন্ধ/reload-এ
// browser-এর নিজের বার্তা)। Browser-এর back button ধরা যায় না।
export function ProfileForm({
  data,
  labels,
  focusField,
  onCancel,
  onSaved,
}: {
  data: ProfileFormData;
  labels: ProfileFormLabels;
  /** "+ যোগ করো" থেকে এলে কোন ঘরে focus */
  focusField: ProfileField | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [initial] = useState(() => toValues(data.initial));
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showSummary, setShowSummary] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isSaving, startSaving] = useTransition();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  const dirty = (Object.keys(initial) as (keyof FormValues)[]).some((key) => initial[key] !== values[key]);
  const selectedGrade = data.grades.find((grade) => grade.slug === values.gradeSlug) ?? null;
  const institution: InstitutionKind = selectedGrade?.institution ?? "any";

  // খোলার সাথে focus: "+ যোগ করো"-র ঘরে, নাহলে form-এর শিরোনামে (mobile-এ keyboard নিজে খুলে না যায়)।
  // Ref callback একবারই বানানো (useState), নাহলে প্রতি render-এ আবার চলে focus সরিয়ে দিত।
  const [focusOnMount] = useState(() => (form: HTMLFormElement | null) => {
    formRef.current = form;
    if (!form) return;
    const target = focusField && form.querySelector<HTMLElement>(`[data-field="${focusField}"]`);
    const input = target && (target.matches("input") ? target : target.querySelector<HTMLElement>("button"));
    (input ?? form.querySelector<HTMLElement>("h2"))?.focus();
  });

  // সেভ না করে চলে যাওয়া (PF-B03): page-এর যেকোনো link-এ চাপলে আগে popup; tab বন্ধ বা reload-এ browser-এর বার্তা
  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [dirty]);

  const changeText = (field: ProfileTextField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field] && !findErrors({ ...values, [field]: value }, data.guardianLocked)[field]) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const leaveText = (field: ProfileTextField) => {
    const error = findErrors(values, data.guardianLocked)[field];
    setErrors((current) => ({ ...current, [field]: error }));
  };

  const chooseGrade = (slug: string) =>
    setValues((current) => (current.gradeSlug === slug ? current : { ...current, gradeSlug: slug, groupSlug: null }));
  const chooseGroup = (slug: string) => setValues((current) => ({ ...current, groupSlug: slug }));

  const showErrors = (found: FieldErrors) => {
    flushSync(() => {
      setErrors(found);
      setShowSummary(true);
    });
    formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  };

  const save = () => {
    const found = findErrors(values, data.guardianLocked);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setFailed(false);
    startSaving(async () => {
      try {
        const result = await mockSaveProfile(values);
        if (result.ok) {
          // নতুন তথ্য server থেকে আনা আর তথ্যের রূপে ফেরা একসাথে, যাতে পুরোনো তথ্য এক ঝলক না দেখায়
          startSaving(() => {
            router.refresh();
            onSaved();
          });
        } else if (Object.keys(result.errors).length > 0) {
          startSaving(() => {
            setErrors(result.errors);
            setShowSummary(true);
          });
        } else {
          startSaving(() => setFailed(true));
        }
      } catch {
        startSaving(() => setFailed(true));
      }
    });
  };

  const errorCount = Object.values(errors).filter(Boolean).length;
  const textField = (field: ProfileTextField, props: { label: string; placeholder?: string; type?: string; inputMode?: "tel"; autoComplete?: string; disabled?: boolean }) => (
    <TextField
      data-field={field}
      value={values[field]}
      onChange={(value) => changeText(field, value)}
      onBlur={() => leaveText(field)}
      error={errors[field] ? labels.errors[errors[field]] : null}
      {...props}
    />
  );

  return (
    <>
      <form
        ref={focusOnMount}
        noValidate
        aria-labelledby="profile-form-title"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="flex flex-col gap-4 rounded-[10px] border bg-card p-4 lg:p-6"
      >
        <h2 id="profile-form-title" tabIndex={-1} className="text-lg font-bold outline-none">
          {labels.title}
        </h2>

        {showSummary && errorCount > 0 && (
          <p
            role="alert"
            className="flex items-center gap-2 rounded-lg border-[1.5px] border-destructive px-3.5 py-3 text-[15px] text-destructive"
          >
            <CircleAlertIcon aria-hidden="true" className="size-5 shrink-0" />
            <span>
              <b>{labels.summary}</b>{" "}
              {fillText(labels.summaryCount, { count: new Intl.NumberFormat(labels.numberLocale).format(errorCount) })}
            </span>
          </p>
        )}
        {failed && (
          <p role="alert" className="flex items-center gap-2 font-semibold text-destructive">
            <CircleAlertIcon aria-hidden="true" className="size-5 shrink-0" />
            {labels.saveFailed}
          </p>
        )}

        {textField("fullName", { label: labels.fullName, placeholder: labels.fullNamePlaceholder, autoComplete: "name" })}
        <div className="grid gap-4 md:grid-cols-2">
          {textField("mobile", {
            label: labels.mobile,
            placeholder: labels.mobilePlaceholder,
            type: "tel",
            inputMode: "tel",
            autoComplete: "tel-national",
          })}
          <div className="flex flex-col gap-1.5">
            {textField("guardianMobile", {
              label: labels.guardianMobile,
              placeholder: labels.mobilePlaceholder,
              type: "tel",
              inputMode: "tel",
              autoComplete: "off",
              disabled: data.guardianLocked,
            })}
            {data.guardianLocked && (
              <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground">
                <LockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {labels.guardianLocked}{" "}
                  {data.whatsappHref && (
                    <a
                      href={data.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-6 font-semibold text-primary underline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {labels.whatsapp}
                      <span className="sr-only"> {labels.newTab}</span>
                    </a>
                  )}
                </span>
              </p>
            )}
          </div>
        </div>
        {textField("address", { label: labels.address, placeholder: labels.addressPlaceholder, autoComplete: "street-address" })}
        <div className="grid gap-4 md:grid-cols-2">
          <div data-field="gradeSlug" className="flex flex-col gap-1.5">
            <ChoiceField label={labels.grade} options={data.grades} selected={values.gradeSlug} onChoose={chooseGrade} />
            <p className="text-[13px] text-muted-foreground">{labels.gradeHint}</p>
          </div>
          {selectedGrade?.hasGroups && (
            <div data-field="groupSlug">
              <ChoiceField label={labels.group} options={data.groups} selected={values.groupSlug} onChoose={chooseGroup} />
            </div>
          )}
        </div>
        {textField("institutionName", {
          label: labels.institution[institution],
          placeholder: labels.institutionPlaceholder[institution],
          autoComplete: "organization",
        })}
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">{labels.gmail}</p>
          <p className="text-[13px] text-muted-foreground">
            {data.email} · {labels.gmailHint}
          </p>
        </div>
        <div className="flex gap-3">
          <button type="button" onClick={onCancel} className={cn(outlineButtonLg, "flex-1 md:flex-none md:px-6")}>
            {labels.cancel}
          </button>
          <button type="submit" disabled={isSaving} aria-busy={isSaving} className={cn(filledButtonLg, "flex-1 md:flex-none md:px-8")}>
            {isSaving ? labels.saving : labels.save}
          </button>
        </div>
      </form>

      <AlertDialog.Root open={leaveTo !== null} onOpenChange={(open) => !open && setLeaveTo(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-[70] flex w-[calc(100%-32px)] max-w-[440px] -translate-1/2 flex-col gap-3 rounded-2xl border bg-background p-6 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none!">
            <AlertDialog.Title className="text-xl font-bold">{labels.leave.title}</AlertDialog.Title>
            <AlertDialog.Description className="text-[15px] text-muted-foreground">{labels.leave.text}</AlertDialog.Description>
            <div className="mt-2 flex gap-3">
              <AlertDialog.Action
                onClick={() => {
                  const href = leaveTo;
                  setLeaveTo(null);
                  if (href) router.push(href);
                }}
                className={cn(outlineButton, "flex-1")}
              >
                {labels.leave.go}
              </AlertDialog.Action>
              <AlertDialog.Cancel className={cn(filledButton, "flex-1")}>{labels.leave.stay}</AlertDialog.Cancel>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
