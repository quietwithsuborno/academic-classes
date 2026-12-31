"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { filledButton, outlineButton } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffTextField } from "@/components/staff/staff-field";
import { StaffNote } from "@/components/staff/staff-note";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { MemberLookup, MemberRole } from "@/lib/api/staff-types";
import { isEmail, isReason, normalizeEmail, readContact, resultOf } from "@/lib/member-form";
import { memberFilterParams } from "@/lib/member-search";
import { formatDayMonth } from "@/lib/schedule-format";
import { ContactFields } from "./contact-fields";
import { RolePicker } from "./role-picker";
import { type InvitationToSend, SendInvitation } from "./send-invitation";

type Fields = { email: string; phone: string; address: string; role: MemberRole };
const empty: Fields = { email: "", phone: "", address: "", role: "editor" };

const TYPING_MS = 400;

const lookUp = (email: string, signal: AbortSignal) => ask(api.GET("/api/v1/staff-members/lookup", { params: { query: { email } }, signal }));

/** লেখা থামলে এই Gmail-এর অবস্থা আনে। `undefined`: এখনো আসেনি; `null`: আনা যায়নি। */
function useLookup(email: string) {
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<{ key: string; answer: MemberLookup | null } | null>(null);
  const key = `${round} ${email}`;
  useEffect(() => {
    if (!isEmail(email)) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      const answer = await lookUp(email, AbortSignal.any([stop.signal, answerTime()]));
      if (!stop.signal.aborted) setFound({ key, answer: answer.ok ? answer.data : null });
    }, TYPING_MS);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [email, key]);
  return { lookup: found?.key === key ? found.answer : undefined, again: () => setRound((now) => now + 1) };
}

/** "নতুন staff যোগ করুন" (ST-B05) */
export function AddMemberButton({ ownId }: { ownId: string }) {
  const t = useTranslations("MemberAdmin.add");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={filledButton}>
        <PlusIcon aria-hidden="true" className="size-[18px]" />
        {t("title")}
      </button>
      {open && <AddMemberDialog ownId={ownId} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Gmail থেকে শুরু, আমন্ত্রণ হয়ে গেলে একই জায়গায় WhatsApp-এ পাঠানো */
export function AddMemberDialog({ ownId, first = empty, onClose }: { ownId: string; first?: Fields; onClose: () => void }) {
  const t = useTranslations("MemberAdmin.add");
  const ta = useTranslations("Admin");
  const router = useRouter();
  const [sent, setSent] = useState<InvitationToSend | null>(null);

  const showWaiting = () => {
    onClose();
    router.push(`${routes.staffMembers}${memberFilterParams({ waiting: true })}`);
    router.refresh();
  };
  if (sent) return <SendInvitation invitation={sent} onClose={showWaiting} />;
  return (
    <QbAiDialog open onClose={onClose} title={t("title")} closeLabel={ta("close")}>
      <AddMemberForm
        ownId={ownId}
        first={first}
        onClose={onClose}
        onInvited={(invitation) => (invitation ? setSent(invitation) : showWaiting())}
      />
    </QbAiDialog>
  );
}

function AddMemberForm({
  ownId,
  first,
  onClose,
  onInvited,
}: {
  ownId: string;
  first: Fields;
  onClose: () => void;
  /** null: আমন্ত্রণ হয়েছে, কিন্তু কবে শেষ তা আনা যায়নি */
  onInvited: (invitation: InvitationToSend | null) => void;
}) {
  const t = useTranslations("MemberAdmin.add");
  const ta = useTranslations("Admin");
  const roleName = useTranslations("Staff.roles");
  const router = useRouter();
  const [fields, setFields] = useState(first);
  const [leftEmail, setLeftEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const { phone, address, role } = fields;
  const email = normalizeEmail(fields.email);
  const { lookup, again } = useLookup(email);
  const contact = readContact(phone, address);
  const isFree = lookup?.state === "new" || lookup?.state === "user";
  // আগের staff বা আমন্ত্রণ ধরা পড়লে বাকি ঘরের কাজ নেই
  const needsFields = !lookup || isFree;

  const set = (change: Partial<Fields>) => {
    setError(null);
    setFields((now) => ({ ...now, ...change }));
  };
  /** না হলে কারণ দেখায়, আর Gmail-এর অবস্থা আবার আনে: হয়তো এর মাঝে সেটাই বদলেছে */
  const failed = (answer: Extract<Answered<unknown>, { ok: false }>) => {
    setError(ta(`results.${resultOf(answer)}`));
    if (answer.reached) again();
  };

  const save = () => {
    if (!lookup || !isFree || contact.problem) return;
    const { person } = lookup;
    startTransition(async () => {
      if (person) {
        const body = { role, contact: contact.contact };
        const answer = await ask<unknown>(api.PUT("/api/v1/users/{id}/staff-role", { params: { path: { id: person.id } }, body, signal: answerTime() }));
        if (!answer.ok) return failed(answer);
        showQbToast(t("made", { name: person.name, role: roleName(role) }));
        router.push(routes.staffMember(person.id));
        return onClose();
      }
      const answer = await ask<unknown>(api.POST("/api/v1/staff-invitations", { body: { email, role, ...contact.contact }, signal: answerTime() }));
      if (!answer.ok) return failed(answer);
      const now = await lookUp(email, answerTime());
      const invitation = now.ok ? now.data.invitation : null;
      onInvited(invitation && { email, role, phone: contact.contact.phone, expiresAt: invitation.expiresAt });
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
      <StaffTextField
        label={t("email")}
        value={fields.email}
        onChange={(value) => set({ email: value })}
        onBlur={() => setLeftEmail(true)}
        placeholder={t("emailExample")}
        error={leftEmail && email && !isEmail(email) ? t("emailError") : null}
        inputMode="email"
        autoFocus={!first.email}
      />
      <div role="status" className="-mt-2.5 text-sm text-muted-foreground empty:hidden">
        {isEmail(email) && lookup === undefined && t("looking")}
        {lookup?.state === "new" && t("isNew")}
        {lookup?.state === "user" && t("isUser", { name: lookup.person?.name ?? email })}
      </div>
      {lookup === null && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm font-medium text-destructive">
            {t("lookupFailed")}
          </p>
          <button type="button" onClick={again} className={outlineButton}>
            {t("lookAgain")}
          </button>
        </div>
      )}
      {lookup && !isFree && <Taken lookup={lookup} email={email} ownId={ownId} onClose={onClose} onChanged={again} />}
      {needsFields && (
        <>
          <ContactFields phone={phone} address={address} problem={contact.problem} onChange={set} />
          <RolePicker value={role} onChange={(value) => set({ role: value })} />
          {role === "superAdmin" && (
            <StaffNote>
              {t.rich("superAdminNote", { who: lookup?.person?.name || (isEmail(email) ? email : t("thisPerson")), b: (text) => <b>{text}</b> })}
            </StaffNote>
          )}
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2.5">
            <button type="button" onClick={onClose} className={outlineButton}>
              {ta("cancel")}
            </button>
            <button type="submit" disabled={!isFree || contact.problem !== null || isPending} className={filledButton}>
              {lookup?.person ? t("make", { name: lookup.person.name, role: roleName(role) }) : t("invite")}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

/** এই Gmail দিয়ে এখনই নতুন staff করা যায় না: কেন, আর তার বদলে কী করবেন */
function Taken({
  lookup: { person, invitation },
  email,
  ownId,
  onClose,
  onChanged,
}: {
  lookup: MemberLookup;
  email: string;
  ownId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("MemberAdmin.add");
  const ta = useTranslations("Admin");
  const roleName = useTranslations("Staff.roles");
  const rawLocale = useLocale();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const bold = { b: (text: ReactNode) => <b>{text}</b> };

  const run = (call: () => Promise<Answered<unknown>>) =>
    startTransition(async () => {
      const answer = await call();
      if (!answer.ok && answer.code !== "NOT_FOUND") return setError(ta(`results.${resultOf(answer)}`));
      onChanged();
      router.refresh();
    });
  const problem = error && (
    <p role="alert" className="text-sm font-medium text-destructive">
      {error}
    </p>
  );

  if (invitation) {
    const path = { params: { path: { id: invitation.id } } };
    return (
      <>
        <p className="text-[15px] wrap-anywhere">{t("invited", { email, role: roleName(invitation.role) })}</p>
        <StaffNote>{t.rich("invitedNote", bold)}</StaffNote>
        {problem}
        <button
          type="button"
          disabled={isPending}
          onClick={() => run(() => ask(api.POST("/api/v1/staff-invitations/{id}/cancel", { ...path, signal: answerTime() })))}
          className={`${outlineButton} self-end`}
        >
          {t("cancelOld")}
        </button>
      </>
    );
  }
  if (!person) return null;
  const { id, name, staffRole, suspension } = person;
  const toPage = (
    <Link href={routes.staffMember(id)} onClick={onClose} className={`${outlineButton} self-end`}>
      {t("openPage", { name })}
    </Link>
  );
  if (person.status !== "suspended") {
    return (
      <>
        <p className="text-[15px]">{t("isStaff", { name, role: staffRole ? roleName(staffRole) : "" })}</p>
        <StaffNote>{t.rich("isStaffNote", { ...bold, name })}</StaffNote>
        {toPage}
      </>
    );
  }
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const by = suspension?.by;
  return (
    <>
      <p className="text-[15px]">
        {suspension && by
          ? t("suspendedBy", { name, who: by.id === ownId ? "you" : "other", by: by.name ?? "", date: formatDayMonth(suspension.at, locale) })
          : t("suspended", { name })}
      </p>
      <StaffNote>{t.rich("suspendedNote", { ...bold, name })}</StaffNote>
      {staffRole ? (
        toPage
      ) : (
        // Staff না, তাই তাঁর আলাদা page নেই; এখান থেকেই চালু
        <>
          <StaffTextField label={t("reason", { name })} value={reason} onChange={setReason} />
          {problem}
          <button
            type="button"
            disabled={isPending || !isReason(reason)}
            onClick={() =>
              run(() =>
                ask<unknown>(api.POST("/api/v1/users/{id}/unsuspend", { params: { path: { id } }, body: { reason: reason.trim() }, signal: answerTime() })),
              )
            }
            className={`${outlineButton} self-end`}
          >
            {t("unsuspend", { name })}
          </button>
        </>
      )}
    </>
  );
}
