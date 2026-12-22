"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { routes } from "@/config/site";
import { mockLogout } from "@/lib/mock-data/auth-actions";

/** Avatar menu আর ☰ menu-র "লগআউট": cookie মোছা → page নতুন অবস্থায় (visitor) আবার render */
export function useMockLogout() {
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const logout = () => {
    startTransition(async () => {
      await mockLogout();
      // Dashboard শুধু student-এর (D-B17) — সেখান থেকে লগআউট হলে home-এ
      if (pathname.startsWith(routes.dashboard)) router.push(routes.home);
      else router.refresh();
    });
  };

  return { logout, isPending };
}
