"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { filledButton, focusRing, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import type { MemberDetails } from "@/lib/api/staff-types";
import { readContact, resultOf } from "@/lib/member-form";
import { cn } from "@/lib/utils";
import { ContactFields } from "./contact-fields";

type Props = { member: Pick<MemberDetails, "id" | "name" | "phone" | "address">; isOwn: boolean };

/** "ফোন, ঠিকানা বদলান" (ST-B09) */
export function EditContactButton(props: Props) {
  const t = useTranslations("MemberAdmin.contact");
  const ta = useTranslations("Admin");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn("inline-flex min-h-11 items-center text-[15px] underline underline-offset-4 hover:text-primary", focusRing)}
      >
        {t("change")}
      </button>
      <QbAiDialog open={open} onClose={close} title={t("title", { who: props.isOwn ? "you" : "other", name: props.member.name })} closeLabel={ta("close")}>
        <ContactForm {...props} onClose={close} />
      </QbAiDialog>
    </>
  );
}

function ContactForm({ member: { id, name, ...saved }, isOwn, onClose }: Props & { onClose: () => void }) {
  const t = useTranslations("MemberAdmin.contact");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [fields, setFields] = useState({ phone: saved.phone ?? "", address: saved.address ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const contact = readContact(fields.phone, fields.address);
  const who = isOwn ? "you" : "other";

  const save = () => {
    if (contact.problem) return;
    const body = contact.contact;
    startTransition(async () => {
      const answer = await ask<unknown>(api.PUT("/api/v1/staff-members/{id}/contact", { params: { path: { id } }, body, signal: answerTime() }));
      if (!answer.ok) return setError(ta(`results.${resultOf(answer)}`));
      showQbToast(t("done", { who, name }));
      onClose();
      router.refresh();
    });
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <ContactFields
        {...fields}
        problem={contact.problem}
        onChange={(change) => {
          setError(null);
          setFields((now) => ({ ...now, ...change }));
        }}
      />
      <p className="text-sm text-muted-foreground">{t("hint", { who, name })}</p>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2.5">
        <button type="button" onClick={onClose} className={outlineButton}>
          {ta("cancel")}
        </button>
        <button type="submit" disabled={contact.problem !== null || isPending} className={filledButton}>
          {t("save")}
        </button>
      </div>
    </form>
  );
}
