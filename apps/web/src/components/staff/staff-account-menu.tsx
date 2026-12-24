"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DropdownMenu } from "radix-ui";
import { ArrowLeftRightIcon, ChevronDownIcon, LogOutIcon } from "lucide-react";
import { endApiSession, useUsesApi } from "@/components/auth/api-login";
import { UserAvatar } from "@/components/profile/user-avatar";
import { focusRing } from "@/components/common/buttons";
import { routes } from "@/config/site";
import { staffLogout } from "@/lib/mock-data/staff-actions";
import { cn } from "@/lib/utils";

// Staff-এর উপরের বারের ছবি + "নাম · role ▾" (wireframe Q-01)। চাপলে ছোট menu: নাম, role, লগআউট।
// Student-এর `AccountMenu` থেকে আলাদা, কারণ mock-এ logout আলাদা (শুধু staff-এর cookie; student-এর login থাকে)।
// Mobile-এ শুধু ছবি (জায়গা কম)।
export function StaffAccountMenu({
  userId,
  name,
  roleLabel,
  otherArea,
  labels,
}: {
  userId: string;
  name: string;
  roleLabel: string;
  otherArea: { href: string; label: string } | null;
  labels: { trigger: string; logout: string };
}) {
  const router = useRouter();
  const usesApi = useUsesApi();
  const [isPending, startTransition] = useTransition();

  const logout = () => {
    startTransition(async () => {
      if (usesApi && !(await endApiSession())) return;
      await staffLogout();
      router.push(routes.home);
    });
  };

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={labels.trigger}
        className={cn(
          "group flex h-11 shrink-0 items-center justify-center gap-2 rounded-full transition-colors lg:max-w-72 lg:border lg:bg-background lg:pr-2.5 lg:pl-1 lg:hover:border-primary/60 lg:data-[state=open]:border-primary",
          focusRing
        )}
      >
        <UserAvatar userId={userId} name={name} className="size-10 text-sm lg:size-[34px]" />
        <span aria-hidden="true" className="hidden truncate text-[15px] font-medium lg:inline">
          {name} · {roleLabel}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="hidden size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none lg:block"
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-48 rounded-[10px] border bg-popover p-1.5 text-popover-foreground shadow-lg data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!"
        >
          <DropdownMenu.Label className="px-3 py-2">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block text-xs text-muted-foreground">{roleLabel}</span>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {otherArea && (
            <DropdownMenu.Item
              asChild
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-[15px] outline-none data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground"
            >
              <Link href={otherArea.href}>
                <ArrowLeftRightIcon aria-hidden="true" className="size-[18px]" />
                {otherArea.label}
              </Link>
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            disabled={isPending}
            onSelect={logout}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-3 text-[15px] outline-none data-[disabled]:opacity-60 data-[highlighted]:bg-secondary data-[highlighted]:text-secondary-foreground"
          >
            <LogOutIcon aria-hidden="true" className="size-[18px]" />
            {labels.logout}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
