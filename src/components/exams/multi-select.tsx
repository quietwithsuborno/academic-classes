"use client";

import { useId } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { Popover } from "radix-ui";
import { cn } from "@/lib/utils";
import type { Option } from "./exam-data";

// খোলা অবস্থায় (Radix-এর data-state বা aria-expanded) গোলাপি border আর হালকা ring (D-207)
export const selectBoxClass =
  "group/select relative flex min-h-11 w-full flex-wrap items-center gap-1 rounded-lg border border-input bg-background py-[5px] pr-9 pl-2 text-left transition-[border-color,box-shadow] hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-muted disabled:hover:border-input data-[state=open]:border-primary data-[state=open]:ring-3 data-[state=open]:ring-primary/15 aria-expanded:border-primary aria-expanded:ring-3 aria-expanded:ring-primary/15";

export const selectChevronClass =
  "absolute top-[13px] right-2.5 size-[18px] text-muted-foreground transition-transform motion-reduce:transition-none group-data-[state=open]/select:rotate-180 group-aria-expanded/select:rotate-180";

export function Chip({ children, strong = false }: { children: string; strong?: boolean }) {
  return (
    <span
      className={cn(
        "max-w-full truncate rounded-full px-2.5 py-[3px] text-[13px] font-semibold",
        strong ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
      )}
    >
      {children}
    </span>
  );
}

/** Checkbox-এর নিজস্ব রূপ: গোল কোণার বাক্স, টিক দিলে গোলাপি ভরাট + সাদা টিক চিহ্ন (D-207) */
export function CheckBox({
  checked,
  disabled,
  onChange,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  className?: string;
}) {
  return (
    <span className={cn("relative grid size-5 shrink-0 place-items-center", className)}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="peer size-5 cursor-pointer appearance-none rounded-[6px] border-2 border-input bg-background transition-colors checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed"
      />
      <CheckIcon
        aria-hidden="true"
        strokeWidth={3}
        className="pointer-events-none absolute size-3.5 text-primary-foreground opacity-0 peer-checked:opacity-100"
      />
    </span>
  );
}

/** প্রথম কয়টা বাছাই পুরো নামে, তার পরেরগুলো "+১" (D-207) */
const VISIBLE_CHIPS = 4;

export type MultiSelectLabels = {
  selectAll: string;
  clear: string;
  /** "{count}টি বাছা হয়েছে" */
  selectedCount: (count: number) => string;
};

// একাধিক বাছার dropdown (EX-B05): বাছাইগুলো ছোট chip, চারটার বেশি হলে "+১"। ভেতরে checkbox-এর তালিকা (Radix Popover),
// নিচে "সব বাছো" / "মুছে দাও"।
export function MultiSelect({
  label,
  hint,
  placeholder,
  options,
  selected,
  onChange,
  moreText,
  labels,
}: {
  label: string;
  hint: string;
  placeholder: string;
  options: (Option & { short?: string })[];
  selected: string[];
  onChange: (selected: string[]) => void;
  /** বাকি কয়টা → "+১" */
  moreText: (count: number) => string;
  labels: MultiSelectLabels;
}) {
  const id = useId();
  const chosen = options.filter((option) => selected.includes(option.id));
  const toggle = (optionId: string) =>
    onChange(selected.includes(optionId) ? selected.filter((item) => item !== optionId) : [...selected, optionId]);
  const allChosen = chosen.length === options.length;

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span id={`${id}-label`} className="text-[13px] font-semibold">
        {label} <span className="font-normal text-muted-foreground">{hint}</span>
      </span>
      <Popover.Root>
        <Popover.Trigger
          id={`${id}-button`}
          aria-labelledby={`${id}-label ${id}-button`}
          disabled={options.length === 0}
          className={selectBoxClass}
        >
          {chosen.length === 0 && <span className="pl-1 text-[15px] text-muted-foreground">{placeholder}</span>}
          {chosen.slice(0, VISIBLE_CHIPS).map((option) => (
            <Chip key={option.id}>{option.short ?? option.label}</Chip>
          ))}
          {chosen.length > VISIBLE_CHIPS && <Chip strong>{moreText(chosen.length - VISIBLE_CHIPS)}</Chip>}
          <ChevronDownIcon aria-hidden="true" className={selectChevronClass} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            // নিচের tab bar-এ ঢাকা না পড়তে
            collisionPadding={{ top: 80, bottom: 90, left: 12, right: 12 }}
            aria-labelledby={`${id}-label`}
            className="z-50 flex max-h-[min(380px,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-[240px] flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-[0_12px_32px_rgb(0_0_0/0.16)] outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none"
          >
            <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {options.map((option) => {
                const on = selected.includes(option.id);
                return (
                  <li key={option.id}>
                    <label
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[15px] leading-snug transition-colors hover:bg-accent",
                        on && "bg-primary/8 font-semibold hover:bg-primary/12"
                      )}
                    >
                      <CheckBox checked={on} onChange={() => toggle(option.id)} />
                      {option.label}
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t bg-muted/50 px-3 py-1">
              <span aria-live="polite" className="text-[13px] text-muted-foreground">
                {labels.selectedCount(chosen.length)}
              </span>
              <button
                type="button"
                onClick={() => onChange(allChosen ? [] : options.map((option) => option.id))}
                className="min-h-11 rounded-md px-2 text-[14px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {allChosen ? labels.clear : labels.selectAll}
              </button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
