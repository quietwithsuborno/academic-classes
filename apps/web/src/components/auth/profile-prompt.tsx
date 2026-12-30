"use client";

import { useEffect, useId, useRef, useState, useTransition, type ComponentProps } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { CircleAlertIcon, XIcon } from "lucide-react";
import { MascotPicker } from "@/components/common/mascot-picker";
import { Button } from "@/components/ui/button";
import { mockFinishProfilePopup, mockSaveProfileField } from "@/lib/mock-data/profile-actions";
import { checkTextField, type ProfileError, type ProfileTextField } from "@/lib/profile-validation";
import { saveMascot } from "@/lib/save-mascot";
import type { Mascot, StudentProfile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { focusAccountButton } from "./auth-focus";
import type { MascotPromptLabels } from "./mascot-prompt";
import { takeProfileDeferred } from "./profile-gate";

type InstitutionKind = "school" | "college" | "any";

const OPEN_DELAY_MS = 300;

const TEXT_FIELDS: ProfileTextField[] = ["fullName", "mobile", "guardianMobile", "address", "institutionName"];

export type ProfilePromptLabels = {
  title: string;
  close: string;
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
  save: string;
  mascot: MascotPromptLabels;
  errors: Record<ProfileError, string>;
};

/** শ্রেণি: নাম চালু ভাষায় server-এ (D-32); ধরন আর বিভাগ Admin-এর তালিকা থেকে (A-B15) */
export type ProfileGradeOption = { slug: string; name: string; institution: "school" | "college"; hasGroups: boolean };
export type ProfileGroupOption = { slug: string; name: string };

/** ঘরে যা লেখা আছে (ফাঁকা = ""), শ্রেণি/বিভাগ null = বাছা হয়নি */
type FormValues = Record<ProfileTextField, string> & Pick<StudentProfile, "gradeSlug" | "groupSlug">;

type FieldErrors = Partial<Record<ProfileTextField, ProfileError>>;

// A-04 Login-এর পরের তথ্যের popup (spec 5.5, wireframe 05–09; সর্বশেষ 17 Nov: সব ঘর একসাথে)।
// শিরোনাম আর ×; ব্যাখ্যার লাইন নেই (A-B11)। সব ঘর ঐচ্ছিক। শ্রেণি বাছলে বিভাগ শুধু বিভাগওয়ালা
// শ্রেণিতে আসে, আর শেষ ঘরের নাম স্কুল/কলেজ হয় (A-B14)। বাইরে চাপলে বন্ধ হয় না (লেখার ঘর আছে,
// ভুলে চাপলে হারানোর ভয়); Esc আর × চলে।
//
// সেভ (A-B13): ঠিক মান দিয়ে ঘর থেকে বের হলেই (বা chip চাপলেই) সেই ঘর চুপচাপ সেভ। ভুল হলে ঘর থেকে
// বের হওয়ার পর বার্তা (টাইপের মাঝে না, A-B16); ঠিক করতে থাকলে ঠিক হওয়া মাত্র বার্তা সরে। "সেভ করো":
// সব ঘর যাচাই — ভুল থাকলে বার্তা আর প্রথম ভুল ঘরে focus, না থাকলে সব সেভ করে বন্ধ। × : ঠিক মানগুলো
// রেখে বন্ধ। Server action-গুলো Next.js একটার পর একটা চালায় (docs: "sequential dispatch"), তাই
// ঘর ছাড়ার সেভ আর বন্ধের সেভ একসাথে পড়লেও একে অপরকে মুছে দেয় না।
export function ProfilePromptDialog({
  initialProfile,
  grades,
  groups,
  labels,
}: {
  initialProfile: StudentProfile;
  grades: ProfileGradeOption[];
  groups: ProfileGroupOption[];
  labels: ProfilePromptLabels;
}) {
  const router = useRouter();
  // খোলে mount-এর একটু পরে, সাথে সাথে না: popup বাকি থাকা অবস্থায় page reload করলে React তখনো
  // page-এর বাকি অংশ hydrate করছে, আর Radix popup খুলেই পেছনের সব element-এ `aria-hidden` বসায় —
  // তাতে hydration mismatch error। Login-এর পরে এই দেরিতে login popup-এর বন্ধ হওয়াও শেষ হয়।
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const [, startFinish] = useTransition();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [values, setValues] = useState<FormValues>(() => ({
    fullName: initialProfile.fullName ?? "",
    mobile: initialProfile.mobile ?? "",
    guardianMobile: initialProfile.guardianMobile ?? "",
    address: initialProfile.address ?? "",
    gradeSlug: initialProfile.gradeSlug,
    groupSlug: initialProfile.groupSlug,
    institutionName: initialProfile.institutionName ?? "",
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [mascot, setMascot] = useState<Mascot | null>(null);
  const chooseMascot = (chosen: Mascot) => {
    setMascot(chosen);
    void saveMascot(chosen, false);
  };
  // শেষ সেভ হওয়া মান: ঘর থেকে বের হলে একই মান আবার পাঠানো হয় না
  const savedRef = useRef<Partial<Record<ProfileTextField, string | null>>>({ ...initialProfile });

  const selectedGrade = grades.find((grade) => grade.slug === values.gradeSlug) ?? null;
  const institution: InstitutionKind = selectedGrade?.institution ?? "any";

  const changeText = (field: ProfileTextField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    // বার্তা আগে থেকে থাকলে, ঠিক হওয়া মাত্র সরে (নতুন বার্তা শুধু ঘর থেকে বের হলে)
    if (errors[field] && !checkTextField(field, value).error) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };

  const leaveText = (field: ProfileTextField) => {
    const { value, error } = checkTextField(field, values[field]);
    setErrors((current) => ({ ...current, [field]: error ?? undefined }));
    if (error || savedRef.current[field] === value) return;
    savedRef.current[field] = value;
    // চুপচাপ সেভ; net না থাকলে ব্যর্থ হলেও student আটকায় না — বন্ধের সময় সব আবার পাঠানো হয় (A-B13)
    mockSaveProfileField(field, value).catch(() => {
      savedRef.current[field] = undefined;
    });
  };

  // শ্রেণি বদলালে আগের বিভাগ মুছে যায় (A-B14; server-এও একই নিয়ম)
  const chooseGrade = (slug: string) => {
    if (values.gradeSlug === slug) return;
    setValues((current) => ({ ...current, gradeSlug: slug, groupSlug: null }));
    mockSaveProfileField("gradeSlug", slug).catch(() => {});
  };
  const chooseGroup = (slug: string) => {
    if (values.groupSlug === slug) return;
    setValues((current) => ({ ...current, groupSlug: slug }));
    mockSaveProfileField("groupSlug", slug).catch(() => {});
  };

  // বন্ধ: popup আগে বন্ধ (animation), তারপর server-এ ঠিক মানগুলো আর শেষ চিহ্ন, তারপর refresh —
  // তখন root আর এটা বসায় না। ভুল মান server যাচাইয়ে বাদ পড়ে।
  const close = () => {
    setOpen(false);
    startFinish(async () => {
      await mockFinishProfilePopup(values);
      router.refresh();
    });
  };

  // "সেভ করো": সব ঘর যাচাই; ভুল থাকলে বার্তা দেখিয়ে প্রথম ভুল ঘরে focus, popup খোলা থাকে
  const save = () => {
    const found: FieldErrors = {};
    for (const field of TEXT_FIELDS) {
      const { error } = checkTextField(field, values[field]);
      if (error) found[field] = error;
    }
    if (Object.keys(found).length > 0) {
      flushSync(() => setErrors(found));
      formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    close();
  };

  const textField = (field: ProfileTextField, props: Omit<TextFieldProps, "value" | "onChange" | "onBlur" | "error">) => (
    <TextField
      value={values[field]}
      onChange={(value) => changeText(field, value)}
      onBlur={() => leaveText(field)}
      error={errors[field] ? labels.errors[errors[field]] : null}
      {...props}
    />
  );

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] backdrop-blur-[4px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
        <Dialog.Content
          ref={contentRef}
          // ব্যাখ্যার লাইন ইচ্ছা করে নেই (A-B11); শিরোনামই যথেষ্ট
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // প্রথম ঘরে focus দিলে phone-এ keyboard নিজে খুলে popup ঢেকে দেয়; তাই popup-এ focus,
            // Tab চাপলে প্রথম ঘর
            event.preventDefault();
            contentRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            // Focus কোথায় ফিরবে: কোনো কাজের জন্য login হলে সেই button (তারপর কাজটা চলে, D-124);
            // নাহলে profile ছবি ("লগইন" button আর নেই)
            event.preventDefault();
            const { action, focus } = takeProfileDeferred();
            if (focus?.isConnected && focus.getClientRects().length > 0) focus.focus();
            else focusAccountButton();
            action?.();
          }}
          onInteractOutside={(event) => event.preventDefault()}
          className={cn(
            // Mobile: দুই পাশে ১০px (wireframe ৩৭০/৩৯০), padding ১৮px; sm থেকে ৫৬০px, padding ৩০px।
            // ছোট screen-এ (বা keyboard খুললে) popup-এর ভেতরে scroll (A-B12)।
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-20px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3.5 overflow-y-auto overscroll-contain rounded-2xl bg-card p-[18px] text-card-foreground shadow-[0_20px_50px_rgb(0_0_0/0.35)] outline-none sm:p-[30px] dark:border",
            "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none!"
          )}
        >
          <Dialog.Close
            aria-label={labels.close}
            className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <XIcon aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
          </Dialog.Close>

          <Dialog.Title className="pr-12 text-[22px] leading-snug font-bold">{labels.title}</Dialog.Title>

          <form
            ref={formRef}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
            className="flex flex-col gap-3"
          >
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-[15px] font-semibold">{labels.mascot.pick}</legend>
              <MascotPicker value={mascot} onChoose={chooseMascot} label={labels.mascot.pick} names={labels.mascot.names} />
              <p className="text-sm text-muted-foreground">{labels.mascot.later}</p>
            </fieldset>
            {textField("fullName", {
              label: labels.fullName,
              placeholder: labels.fullNamePlaceholder,
              autoComplete: "name",
            })}
            {/* দুই নম্বর desktop/tablet-এ পাশাপাশি, phone-এ একটার নিচে একটা (wireframe 05/06) */}
            <div className="grid gap-3 sm:grid-cols-2">
              {textField("mobile", {
                label: labels.mobile,
                placeholder: labels.mobilePlaceholder,
                type: "tel",
                inputMode: "tel",
                autoComplete: "tel-national",
              })}
              {textField("guardianMobile", {
                label: labels.guardianMobile,
                placeholder: labels.mobilePlaceholder,
                type: "tel",
                inputMode: "tel",
                autoComplete: "off",
              })}
            </div>
            {textField("address", {
              label: labels.address,
              placeholder: labels.addressPlaceholder,
              autoComplete: "street-address",
            })}
            <ChoiceField label={labels.grade} options={grades} selected={values.gradeSlug} onChoose={chooseGrade} />
            {selectedGrade?.hasGroups && (
              <ChoiceField label={labels.group} options={groups} selected={values.groupSlug} onChoose={chooseGroup} />
            )}
            {textField("institutionName", {
              label: labels.institution[institution],
              placeholder: labels.institutionPlaceholder[institution],
              autoComplete: "organization",
            })}
            <Button
              type="submit"
              className="mt-1 h-[50px] rounded-lg text-[17px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {labels.save}
            </Button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type TextFieldProps = Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur" | "id"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  /** ঘরের নিচের বার্তা (null = ঠিক আছে) */
  error: string | null;
};

export function TextField({ label, value, onChange, onBlur, error, ...props }: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {/* লেখা ১৬px: iPhone-এ এর ছোট হলে ঘরে চাপলে পুরো page zoom হয়ে যায়।
          ভুল হলে border মোটা আর লাল, সাথে icon ও লেখা — শুধু রঙের উপর ভরসা না (A-B16) */}
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          "h-[46px] w-full rounded-lg bg-card px-3 text-base text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-1",
          error
            ? "border-[2.5px] border-destructive focus-visible:outline-destructive"
            : "border-[1.5px] border-input hover:border-foreground/40 focus-visible:border-primary focus-visible:outline-primary",
          // D-12-এ অভিভাবকের নম্বর একবার দিলে বদলানো যায় না (PF-B05)
          "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:hover:border-input"
        )}
        {...props}
      />
      {error && (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-[13px] font-semibold text-destructive">
          <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
          {error}
        </p>
      )}
    </div>
  );
}

/** শ্রেণি/বিভাগের chip (filter-এর মতো `aria-pressed` + `role="group"`); বেশি হলে পরের লাইনে যায় (A-B14) */
export function ChoiceField({
  label,
  options,
  selected,
  onChoose,
}: {
  label: string;
  options: { slug: string; name: string }[];
  selected: string | null;
  onChoose: (slug: string) => void;
}) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span id={labelId} className="text-sm font-semibold">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isActive = option.slug === selected;
          return (
            <button
              key={option.slug}
              type="button"
              aria-pressed={isActive}
              onClick={() => onChoose(option.slug)}
              className={cn(
                "min-h-11 flex-[1_1_96px] rounded-lg border-[1.5px] px-2 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                isActive
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "border-input bg-card hover:border-primary hover:text-primary"
              )}
            >
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
