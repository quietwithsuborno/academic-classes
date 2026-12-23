"use client";

import { LogOutIcon } from "lucide-react";
import { useLogout } from "@/components/auth/use-logout";

/** প্রোফাইলের "লগআউট" সারি (PF-B10): header-এর menu-র একই logout */
export function LogoutRow({ label, className }: { label: string; className?: string }) {
  const { logout, isPending } = useLogout();
  return (
    <button type="button" onClick={logout} disabled={isPending} aria-busy={isPending} className={className}>
      <LogOutIcon aria-hidden="true" className="size-5" />
      {label}
    </button>
  );
}
