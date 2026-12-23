"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { routes } from "@/config/site";
import { mockLogout } from "@/lib/mock-data/auth-actions";
import { endApiSession, useUsesApi } from "./api-login";

/** Avatar menu আর ☰ menu-র "লগআউট": cookie মোছা → page নতুন অবস্থায় (visitor) আবার render */
export function useLogout() {
  const router = useRouter();
  const pathname = usePathname();
  const usesApi = useUsesApi();
  const [isPending, startTransition] = useTransition();

  const logout = () => {
    startTransition(async () => {
      if (usesApi && !(await endApiSession())) return;
      await mockLogout();
      // Dashboard শুধু student-এর (D-B17) — সেখান থেকে লগআউট হলে home-এ
      if (pathname.startsWith(routes.dashboard)) router.push(routes.home);
      else router.refresh();
    });
  };

  return { logout, isPending };
}
