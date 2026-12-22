"use client";

import { useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { FlaskConicalIcon, XIcon } from "lucide-react";
import type { MockAccount } from "@/lib/mock-data/auth";
import { MOCK_LIVE_STATES, type MockLiveSettings, type MockLiveState } from "@/lib/mock-data/live-class-state";
import { MOCK_BKASH_RESULTS, type MockBkashResult, type MockPurchaseSettings } from "@/lib/mock-data/purchase-state";
import { MOCK_PAGE_FLAGS, type MockPageFlag, type MockPageSettings } from "@/lib/mock-data/pages-state";
import {
  mockResetAll,
  mockResetDeviceChanges,
  mockSetDeviceLimit,
  mockSetLive,
  mockSetPurchase,
  mockTogglePageFlag,
  mockSetLoginAs,
  mockSwitchAccount,
  mockSetStaff,
} from "@/lib/mock-data/mock-panel-actions";
import type { AuthStatus, StaffRole } from "@/lib/types";
import { cn } from "@/lib/utils";
import { focusRing } from "@/components/common/buttons";

type MockPanelLabels = {
  trigger: string;
  triggerLabel: string;
  title: string;
  note: string;
  now: string;
  visitor: string;
  user: string;
  student: string;
  userHint: string;
  switchTitle: string;
  switchHint: string;
  loginAsTitle: string;
  deviceTitle: string;
  deviceHint: string;
  on: string;
  off: string;
  changesLeft: string;
  resetChanges: string;
  resetAll: string;
  liveTitle: string;
  liveHint: string;
  liveStates: Record<MockLiveState, string>;
  chatClosed: string;
  videoFail: string;
  purchaseTitle: string;
  purchaseHint: string;
  pagesTitle: string;
  pagesHint: string;
  pageFlags: Record<MockPageFlag, string>;
  bkashResults: Record<MockBkashResult, string>;
  priceChanged: string;
  bkashDown: string;
  staffTitle: string;
  staffHint: string;
  staffNone: string;
  staffOpen: string;
  staffRoles: Record<StaffRole, string>;
  close: string;
};

// Client file-এ `staff.ts` (next/headers) import করা যায় না, তাই তালিকা এখানে
const STAFF_CHOICES: readonly StaffRole[] = ["superAdmin", "subAdmin", "teacher", "editor"];


/** বাছাইয়ের button (filter-এর মতো `aria-pressed`; বাছা = pink ভরাট) */
function Choice({
  pressed,
  disabled,
  onClick,
  children,
}: {
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "min-h-11 flex-1 rounded-lg border px-2 text-sm font-semibold transition-colors disabled:cursor-wait",
        pressed ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary hover:text-primary",
        focusRing
      )}
    >
      {children}
    </button>
  );
}

function Group({ title, hint, wrap, children }: { title: string; hint?: string; wrap?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-1.5">
      <p className="text-[13px] font-semibold">
        {title}
        {hint && <span className="font-normal text-muted-foreground"> · {hint}</span>}
      </p>
      <div className={cn("flex gap-2", wrap && "flex-wrap [&>button]:basis-[30%]")}>{children}</div>
    </div>
  );
}

// Development-এর Mock panel (A-4): বাঁ পাশের মাঝখানে ছোট "Mock" ট্যাব, চাপলে পাশে panel। প্রতিটা বদল
// server action-এ cookie বসায় → `router.refresh()`, তাই header, ভাসমান button, P-03 সব সাথে সাথে বদলায়।
// Panel খোলা থাকে (layout-এ থাকে বলে refresh-এ মোছে না), পরপর কয়েকটা বদলানো যায়।
export function MockPanel({
  status,
  loginAs,
  deviceLimit,
  live,
  purchase,
  pages,
  staffRole,
  staffHref,
  labels,
}: {
  status: AuthStatus;
  loginAs: MockAccount;
  deviceLimit: boolean;
  live: MockLiveSettings;
  purchase: MockPurchaseSettings;
  pages: MockPageSettings;
  staffRole: StaffRole | null;
  staffHref: string;
  labels: MockPanelLabels;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const run = (action: () => Promise<void>) => {
    startTransition(async () => {
      await action();
      router.refresh();
    });
  };

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={labels.triggerLabel}
        className={cn(
          "fixed top-1/2 left-0 z-40 flex h-[76px] w-7 -translate-y-1/2 flex-col items-center justify-center gap-1 rounded-r-lg bg-foreground text-background opacity-70 shadow-md transition-opacity hover:opacity-100 data-[state=open]:opacity-100 motion-reduce:transition-none print:hidden",
          focusRing
        )}
      >
        <FlaskConicalIcon aria-hidden="true" className="size-4" />
        <span aria-hidden="true" className="text-[11px] font-semibold [writing-mode:vertical-rl]">
          {labels.trigger}
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="center"
          sideOffset={8}
          collisionPadding={12}
          aria-busy={isPending}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-[min(320px,calc(100vw-48px))] flex-col gap-3.5 overflow-y-auto rounded-xl border bg-card p-4 text-card-foreground shadow-[0_12px_32px_rgb(0_0_0/0.22)] outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <p className="text-base font-bold">{labels.title}</p>
              <p className="text-xs text-muted-foreground">{labels.note}</p>
            </div>
            <Popover.Close
              aria-label={labels.close}
              className={cn("-mt-1 -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted", focusRing)}
            >
              <XIcon aria-hidden="true" className="size-4" />
            </Popover.Close>
          </div>

          <p role="status" className="rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground">
            {labels.now}
          </p>

          <Group title={labels.switchTitle} hint={labels.switchHint}>
            {(["visitor", "user", "student"] as const).map((target) => (
              <Choice
                key={target}
                pressed={status === target}
                disabled={isPending}
                onClick={() => run(() => mockSwitchAccount(target))}
              >
                {labels[target]}
              </Choice>
            ))}
          </Group>

          <Group title={labels.loginAsTitle} hint={labels.userHint}>
            {(["user", "student"] as const).map((account) => (
              <Choice
                key={account}
                pressed={loginAs === account}
                disabled={isPending}
                onClick={() => run(() => mockSetLoginAs(account))}
              >
                {labels[account]}
              </Choice>
            ))}
          </Group>

          <Group title={labels.deviceTitle} hint={labels.deviceHint}>
            <Choice pressed={deviceLimit} disabled={isPending} onClick={() => run(() => mockSetDeviceLimit(true))}>
              {labels.on}
            </Choice>
            <Choice pressed={!deviceLimit} disabled={isPending} onClick={() => run(() => mockSetDeviceLimit(false))}>
              {labels.off}
            </Choice>
          </Group>

          <div className="flex items-center justify-between gap-2 text-sm">
            <span>{labels.changesLeft}</span>
            <button
              type="button"
              disabled={isPending}
              onClick={() => run(mockResetDeviceChanges)}
              className={cn("min-h-11 rounded-lg border px-3 font-semibold hover:border-primary hover:text-primary disabled:cursor-wait", focusRing)}
            >
              {labels.resetChanges}
            </button>
          </div>

          <Group title={labels.staffTitle} hint={labels.staffHint} wrap>
            <Choice pressed={staffRole === null} disabled={isPending} onClick={() => run(() => mockSetStaff("none"))}>
              {labels.staffNone}
            </Choice>
            {STAFF_CHOICES.map((role) => (
              <Choice key={role} pressed={staffRole === role} disabled={isPending} onClick={() => run(() => mockSetStaff(role))}>
                {labels.staffRoles[role]}
              </Choice>
            ))}
          </Group>
          {staffRole && (
            <Link
              href={staffHref}
              className={cn("flex min-h-11 items-center justify-center rounded-lg border px-3 text-sm font-semibold hover:border-primary hover:text-primary", focusRing)}
            >
              {labels.staffOpen}
            </Link>
          )}

          <Group title={labels.liveTitle} hint={labels.liveHint} wrap>
            {MOCK_LIVE_STATES.map((state) => (
              <Choice
                key={state}
                pressed={live.state === state}
                disabled={isPending}
                onClick={() => run(() => mockSetLive(state, live.chatClosed, live.videoFail))}
              >
                {labels.liveStates[state]}
              </Choice>
            ))}
          </Group>
          <div className="flex gap-2">
            <Choice
              pressed={live.chatClosed}
              disabled={isPending}
              onClick={() => run(() => mockSetLive(live.state, !live.chatClosed, live.videoFail))}
            >
              {labels.chatClosed}
            </Choice>
            <Choice
              pressed={live.videoFail}
              disabled={isPending}
              onClick={() => run(() => mockSetLive(live.state, live.chatClosed, !live.videoFail))}
            >
              {labels.videoFail}
            </Choice>
          </div>

          <Group title={labels.purchaseTitle} hint={labels.purchaseHint}>
            {MOCK_BKASH_RESULTS.map((result) => (
              <Choice
                key={result}
                pressed={purchase.bkashResult === result}
                disabled={isPending}
                onClick={() => run(() => mockSetPurchase(result, purchase.priceChanged, purchase.bkashDown))}
              >
                {labels.bkashResults[result]}
              </Choice>
            ))}
          </Group>
          <div className="flex gap-2">
            <Choice
              pressed={purchase.priceChanged}
              disabled={isPending}
              onClick={() => run(() => mockSetPurchase(purchase.bkashResult, !purchase.priceChanged, purchase.bkashDown))}
            >
              {labels.priceChanged}
            </Choice>
            <Choice
              pressed={purchase.bkashDown}
              disabled={isPending}
              onClick={() => run(() => mockSetPurchase(purchase.bkashResult, purchase.priceChanged, !purchase.bkashDown))}
            >
              {labels.bkashDown}
            </Choice>
          </div>

          <Group title={labels.pagesTitle} hint={labels.pagesHint} wrap>
            {MOCK_PAGE_FLAGS.map((flag) => (
              <Choice
                key={flag}
                pressed={pages[flag]}
                disabled={isPending}
                onClick={() => run(() => mockTogglePageFlag(flag))}
              >
                {labels.pageFlags[flag]}
              </Choice>
            ))}
          </Group>

          <button
            type="button"
            disabled={isPending}
            onClick={() => run(mockResetAll)}
            className={cn(
              "min-h-11 rounded-lg border border-destructive/60 px-3 text-sm font-semibold text-destructive hover:bg-destructive/10 disabled:cursor-wait",
              focusRing
            )}
          >
            {labels.resetAll}
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
