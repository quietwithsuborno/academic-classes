"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { focusRing } from "@/components/common/buttons";
import { QbAiDialog } from "@/components/qb-ai/qb-ai-dialog";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { cn } from "@/lib/utils";

export type Person = { id: string; name: string; detail: string; photoUrl?: string | null };

/** গোল ছবি, না থাকলে নামের প্রথম অক্ষর */
export function PersonPhoto({ name, photoUrl }: Pick<Person, "name" | "photoUrl">) {
  return (
    <span
      aria-hidden="true"
      className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-semibold text-secondary-foreground"
    >
      {photoUrl ? <Image src={photoUrl} alt="" fill sizes="44px" className="object-cover" /> : name.charAt(0)}
    </span>
  );
}

// মেন্টর বা Teacher বাছার dialog: উপরে খোঁজ, নিচে তালিকা, চাপলেই যোগ।
export function PersonPicker({
  title,
  searchLabel,
  search,
  onSearch,
  people,
  emptyText,
  note,
  error,
  disabled = false,
  onPick,
  onClose,
}: {
  title: string;
  searchLabel: string;
  search: string;
  onSearch: (search: string) => void;
  /** null: এখনো আসছে */
  people: Person[] | null;
  emptyText: string;
  note?: string | null;
  error?: string | null;
  disabled?: boolean;
  onPick: (person: Person) => void;
  onClose: () => void;
}) {
  const t = useTranslations("CourseAdmin.people");
  const ta = useTranslations("Admin");
  return (
    <QbAiDialog open onClose={onClose} title={title} closeLabel={ta("close")}>
      <input
        type="search"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        aria-label={searchLabel}
        placeholder={searchLabel}
        className={cn(qbInputClass, "shrink-0")}
      />
      {error && (
        <p role="alert" className="text-[15px] font-medium text-destructive">
          {error}
        </p>
      )}
      <div role="status" className="text-[15px] text-muted-foreground empty:hidden">
        {!people ? !error && t("pickLoading") : people.length === 0 ? emptyText : null}
      </div>
      {people && people.length > 0 && (
        <ul className="flex flex-col divide-y">
          {people.map((person) => (
            <li key={person.id}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(person)}
                className={cn("flex min-h-14 w-full items-center gap-3 rounded-lg px-1.5 py-2 text-left hover:bg-muted disabled:opacity-60", focusRing)}
              >
                <PersonPhoto {...person} />
                <span className="min-w-0">
                  <b className="block text-[15px]">{person.name}</b>
                  <span className="block text-sm break-words text-muted-foreground">{person.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </QbAiDialog>
  );
}
