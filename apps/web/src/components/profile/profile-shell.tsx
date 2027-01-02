"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronLeftIcon, CircleCheckIcon, PencilIcon, PlusIcon } from "lucide-react";
import { ProgressBar } from "@/components/common/progress-bar";
import type { ProfileField } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PhotoCard, type PhotoLabels } from "./photo-card";
import { ProfileForm, type ProfileFormData, type ProfileFormLabels } from "./profile-form";

/** "আমার তথ্য"-এর এক সারি; ফাঁকা হলে "দেওয়া হয়নি" + "যোগ করো" (কোর্সের সারিতে `empty`-র লেখা) */
export type ProfileRow = {
  key: ProfileField | "courses";
  label: string;
  values: string[];
  addLabel?: string;
  empty?: string;
  /** লেখার জায়গায় বাছার অংশ (শ্রেণি, D-321) */
  choice?: ReactNode;
};

type Labels = {
  infoTitle: string;
  edit: string;
  editLabel: string;
  notGiven: string;
  add: string;
  saved: string;
  back: string;
  photo: PhotoLabels;
  form: ProfileFormLabels;
  photoMaxBytes: number;
};

const card = "clay border bg-card";

/** বসার সাথে focus (module-এ, তাই প্রতি render-এ নতুন function না — নাহলে বারবার focus) */
const focusElement = (element: HTMLElement | null) => element?.focus();

// D-12-এর ভেতরের অংশ (client): তথ্য দেখা ↔ বদলানোর form, "সেভ হয়েছে", ছবি।
// ক্রম: desktop-এ বামে "আমার তথ্য", ডানে ছবি → ডিভাইস (user-এ "কোর্স নেই") → link। Mobile-এ এক কলাম, spec-এর
// ক্রমে (student: ছবি → তথ্য → link → ডিভাইস; user: ছবি → কোর্স নেই → তথ্য → link)। একই HTML, CSS-এ:
// lg-এর নিচে ডানের মোড়ক `display: contents`, তাই ভেতরের box `order` মেনে বসে (D-141-এর মতো)।
// বদলানোর সময় mobile-এ শুধু form (wireframe 06), উপরে "‹ আমার প্রোফাইল"।
export function ProfileShell({
  place,
  title,
  rows,
  completeness,
  person,
  canEdit,
  form,
  labels,
  mascot,
  side,
  links,
}: {
  place: "portal" | "public";
  title: string;
  rows: ProfileRow[];
  completeness: { percent: number; title: string; hint: string; label: string } | null;
  person: { userId: string; name: string; email: string; studentId: string | null };
  /** false: তথ্য শুধু দেখা যায় */
  canEdit: boolean;
  form: ProfileFormData;
  labels: Labels;
  /** "আমার চরিত্র" (D-304) */
  mascot: ReactNode;
  side: ReactNode;
  links: ReactNode;
}) {
  const [editing, setEditing] = useState<{ focus: ProfileField | null } | null>(null);
  const [saved, setSaved] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement | null>(null);
  const student = place === "portal";

  const startEdit = (focus: ProfileField | null) => {
    setSaved(false);
    setEditing({ focus });
  };

  // বাতিল: আগের তথ্য, focus "বদলাও"-এ ফেরে
  const cancel = () => {
    flushSync(() => setEditing(null));
    editButtonRef.current?.focus();
  };

  // সেভ হলে: তথ্যের রূপে ফেরা, উপরে "সেভ হয়েছে।" (screen reader-ও পড়ে); বার্তাটা বসার সাথে নিজেই focus নেয়
  // (নিচের ref callback), কারণ এটা page-এর নতুন data আনার transition-এর ভেতরে ডাকা হয় — সেখানে flushSync চলে না
  const done = () => {
    setEditing(null);
    setSaved(true);
  };

  const hideWhileEditing = editing && "max-lg:hidden";

  return (
    <div className={cn("mx-auto flex max-w-[1180px] flex-col gap-4 lg:gap-6", !student && "px-4 py-6 lg:px-6 lg:py-10")}>
      {editing ? (
        <>
          <button
            type="button"
            onClick={cancel}
            className="-ml-1 flex min-h-11 items-center gap-1 self-start rounded-md px-1 text-lg font-bold focus-visible:outline-2 focus-visible:outline-primary lg:hidden"
          >
            <ChevronLeftIcon aria-hidden="true" className="size-5" />
            {labels.back}
          </button>
          <h1 className="hidden text-[22px] font-bold lg:block lg:text-[30px]">{title}</h1>
        </>
      ) : (
        <h1 className="text-[22px] font-bold lg:text-[30px]">{title}</h1>
      )}

      {saved && !editing && (
        <p
          ref={focusElement}
          tabIndex={-1}
          role="status"
          className="flex items-center gap-2 rounded-[18px] bg-accent px-4 py-3 font-semibold text-accent-foreground outline-none"
        >
          <CircleCheckIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />
          {labels.saved}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-6">
        <div className={cn("lg:col-start-1 lg:row-start-1", student ? "order-2" : "order-3", "lg:order-none")}>
          {editing ? (
            <ProfileForm
              data={form}
              labels={labels.form}
              focusField={editing.focus}
              onCancel={cancel}
              onSaved={done}
            />
          ) : (
            <section aria-labelledby="profile-info" className={cn(card, "p-4 lg:p-6")}>
              <div className="flex items-center justify-between gap-3">
                <h2 id="profile-info" className="text-xl font-bold lg:text-[22px]">
                  {labels.infoTitle}
                </h2>
                {canEdit && <button
                  ref={editButtonRef}
                  type="button"
                  onClick={() => startEdit(null)}
                  aria-label={labels.editLabel}
                  className="clay-soft flex h-11 items-center gap-2 rounded-full bg-card dark:bg-muted px-[18px] text-[15px] font-semibold text-secondary-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <PencilIcon aria-hidden="true" className="size-4" />
                  {labels.edit}
                </button>}
              </div>
              <dl className="mt-2">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className="flex flex-col gap-0.5 border-b-2 border-border/50 py-[13px] last:border-b-0 md:grid md:grid-cols-[minmax(0,240px)_minmax(0,1fr)_auto] md:items-center md:gap-4 lg:max-xl:grid-cols-[minmax(0,130px)_minmax(0,1fr)_auto]"
                  >
                    <dt className="text-sm text-muted-foreground md:text-[15px]">{row.label}</dt>
                    {row.choice ? (
                      <dd className="md:col-span-2">{row.choice}</dd>
                    ) : row.values.length > 0 ? (
                      <dd className="font-semibold md:col-span-2">
                        {row.values.map((value) => (
                          <span key={value} className="block">
                            {value}
                          </span>
                        ))}
                      </dd>
                    ) : (
                      <dd className="flex items-center justify-between gap-3 md:contents">
                        <span className="text-muted-foreground">{row.empty ?? labels.notGiven}</span>
                        {row.key !== "courses" && (
                          <button
                            type="button"
                            onClick={() => startEdit(row.key === "courses" ? null : row.key)}
                            aria-label={row.addLabel}
                            className="flex min-h-11 items-center gap-1 rounded-full px-1 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            <PlusIcon aria-hidden="true" className="size-4" />
                            {labels.add}
                          </button>
                        )}
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>

        <div className="contents lg:col-start-2 lg:row-start-1 lg:flex lg:flex-col lg:gap-[18px]">
          <PhotoCard
            className={cn("order-1 lg:order-none", hideWhileEditing)}
            person={person}
            canEdit={canEdit}
            completeness={completeness}
            labels={labels.photo}
            maxBytes={labels.photoMaxBytes}
          />
          <div className={cn("order-1 lg:order-none", hideWhileEditing)}>{mascot}</div>
          <div className={cn(student ? "order-4" : "order-2", "lg:order-none", hideWhileEditing)}>{side}</div>
          <div className={cn(student ? "order-3" : "order-4", "lg:order-none", hideWhileEditing)}>{links}</div>
        </div>
      </div>
    </div>
  );
}

/** ছবির card-এর নিচের "তোমার তথ্য: ৭টির মধ্যে ৪টি দেওয়া" (PF-B02); সব দেওয়া হলে থাকে না */
export function Completeness({
  completeness,
}: {
  completeness: { percent: number; title: string; hint: string; label: string };
}) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      <p className="font-bold">{completeness.title}</p>
      <ProgressBar value={completeness.percent} label={completeness.label} />
      <p className="text-sm text-muted-foreground">{completeness.hint}</p>
    </div>
  );
}
