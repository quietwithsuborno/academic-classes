"use client";

import { LoaderCircleIcon, SearchIcon } from "lucide-react";
import { focusRing } from "@/components/common/buttons";
import { qbInputClass } from "@/components/qb-papers/qb-paper-fields";
import { cn } from "@/lib/utils";

/** Admin-এর তালিকার খোঁজ: Enter বা icon চাপলে `onGo`। তালিকা আসা পর্যন্ত icon ঘোরে। */
export function StaffSearch({
  value,
  onChange,
  onGo,
  label,
  placeholder = label,
  goLabel,
  isPending,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onGo: () => void;
  label: string;
  placeholder?: string;
  goLabel: string;
  isPending: boolean;
  className?: string;
}) {
  return (
    <form
      role="search"
      className={cn("relative min-w-0", className)}
      onSubmit={(event) => {
        event.preventDefault();
        onGo();
      }}
    >
      <input
        type="search"
        value={value}
        maxLength={100}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        placeholder={placeholder}
        className={cn(qbInputClass, "pr-12")}
      />
      <button type="submit" aria-label={goLabel} className={cn("absolute top-0 right-0 grid size-11 place-items-center rounded-lg", focusRing)}>
        {isPending ? (
          <LoaderCircleIcon aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
        ) : (
          <SearchIcon aria-hidden="true" className="size-5" />
        )}
      </button>
    </form>
  );
}
