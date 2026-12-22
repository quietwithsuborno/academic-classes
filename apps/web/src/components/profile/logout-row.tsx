"use client";

import { LogOutIcon } from "lucide-react";
import { useMockLogout } from "@/components/auth/use-mock-logout";

/** প্রোফাইলের "লগআউট" সারি (PF-B10): header-এর menu-র একই logout */
export function LogoutRow({ label, className }: { label: string; className?: string }) {
  const { logout, isPending } = useMockLogout();
  return (
    <button type="button" onClick={logout} disabled={isPending} aria-busy={isPending} className={className}>
      <LogOutIcon aria-hidden="true" className="size-5" />
      {label}
    </button>
  );
}
