"use client";

import type { ReactNode } from "react";
import { LoginButton } from "@/components/auth/login-dialog";
import { cn } from "@/lib/utils";
import { useDockLoginVisible } from "./dock-login-state";

// Phone/tablet header-এর "লগইন" (D-126): নিচের ভাসমান "লগইন" দেখা দিলে মিলিয়ে যায়, ভাসমানটা সরলে ফেরে।
// জায়গা ধরে রাখে (শুধু opacity/transform, D-39) — logo আর অন্য button নড়ে না। লুকানো অবস্থায়
// `inert`: Tab, click, screen reader কিছুই পায় না।
export function HeaderLoginButton({ children }: { children: ReactNode }) {
  const hidden = useDockLoginVisible();
  return (
    <LoginButton
      focusAfterLogout
      inert={hidden}
      className={cn(
        "h-11 shrink-0 px-3 text-[15px] font-semibold transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none sm:px-4",
        hidden ? "-translate-y-1 opacity-0" : "translate-y-0 opacity-100"
      )}
    >
      {children}
    </LoginButton>
  );
}
