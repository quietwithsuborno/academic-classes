"use client";

import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { ChevronDownIcon, LogOutIcon, ReceiptTextIcon, UserRoundIcon } from "lucide-react";
import { UserAvatar } from "@/components/profile/user-avatar";
import type { Mascot } from "@/lib/types";
import { cn } from "@/lib/utils";
import { requestAuthFocus, useAuthFocusTarget } from "./auth-focus";
import { useLogout } from "./use-logout";

// Header-এর profile-এর ছবি (user ও student, spec 18 Nov): চাপলে ছোট menu — নাম আর "লগআউট"।
// Student portal-এ (D-B13) menu-তে "আমার প্রোফাইল"-ও (`profile`), আর desktop-এ ছবির পাশে নাম ও ▾ (`showName`)।
// Radix DropdownMenu: ↑↓ দিয়ে চলা, Esc-এ বন্ধ, বন্ধ হলে focus ছবিতে ফেরে।
export function AccountMenu({
  userId,
  name,
  mascot,
  labels,
  profile,
  payments,
  showName = false,
  className,
}: {
  /** D-12-এ বদলানো ছবি খুঁজতে */
  userId: string;
  name: string;
  /** ছবি না থাকলে বাছা চরিত্রের মুখ (D-304) */
  mascot: Mascot | null;
  labels: { trigger: string; logout: string };
  /** "আমার প্রোফাইল" link (portal-এ); না দিলে নেই */
  profile?: { href: string; label: string };
  /** "আমার পেমেন্ট" link; `newsText` থাকলে ছবিতে আর link-এ বিন্দু (টাকা মেলেনি, এমন না-পড়া খবর) */
  payments?: { href: string; label: string; newsText: string | null };
  /** ছবির পাশে নাম আর ▾, গোল-কোণা বাক্সে (portal-এর desktop বার, wireframe D-01) */
  showName?: boolean;
  className?: string;
}) {
  const { logout, isPending } = useLogout();
  // Login-এর পর এই ছবি focus নেয় ("লগইন" button আর থাকে না, A1-5)
  const triggerRef = useAuthFocusTarget<HTMLButtonElement>("account");

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        ref={triggerRef}
        data-auth-target="account"
        aria-label={payments?.newsText ? `${labels.trigger}, ${payments.newsText}` : labels.trigger}
        className={cn(
          // ৪৪px চাপার জায়গা, ভেতরে ৪০px গোল ছবি (আগের মাপ, D-12)
          "group relative flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
          showName &&
            "w-auto max-w-56 gap-2 border bg-card pr-2.5 pl-1 transition-colors hover:border-primary/60 data-[state=open]:border-primary",
          className
        )}
      >
        <UserAvatar
          userId={userId}
          name={name}
          mascot={mascot}
          className={cn(
            "size-10 transition-shadow",
            showName
              ? "size-[34px] text-sm"
              : "group-hover:ring-2 group-hover:ring-primary/40 group-data-[state=open]:ring-2 group-data-[state=open]:ring-primary"
          )}
        />
        {payments?.newsText && (
          <span aria-hidden="true" className="absolute top-0 right-0 size-3 rounded-full border-2 border-background bg-primary" />
        )}
        {showName && (
          <>
            <span aria-hidden="true" className="truncate text-[15px] font-medium">
              {name}
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </>
        )}
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-48 clay-dialog rounded-[22px] bg-popover p-1.5 text-popover-foreground data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
        >
          <DropdownMenu.Label className="truncate px-3 py-2 text-sm font-semibold">{name}</DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {profile && (
            <DropdownMenu.Item asChild className={itemClass}>
              <Link href={profile.href}>
                <UserRoundIcon aria-hidden="true" className="size-[18px]" />
                {profile.label}
              </Link>
            </DropdownMenu.Item>
          )}
          {payments && (
            <DropdownMenu.Item asChild className={itemClass}>
              <Link href={payments.href}>
                <ReceiptTextIcon aria-hidden="true" className="size-[18px]" />
                {payments.label}
                {payments.newsText && (
                  <span className="ml-auto rounded-full bg-primary px-2 text-xs leading-5 font-semibold text-primary-foreground">
                    {payments.newsText}
                  </span>
                )}
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            disabled={isPending}
            onSelect={() => {
              requestAuthFocus("login"); // ছবি আর থাকবে না; focus "লগইন"-এ
              logout();
            }}
            className={itemClass}
          >
            <LogOutIcon aria-hidden="true" className="size-[18px]" />
            {labels.logout}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-[15px] outline-none data-[disabled]:opacity-60 data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground";
