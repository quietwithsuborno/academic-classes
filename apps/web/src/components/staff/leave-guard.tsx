"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { StaffConfirm } from "./staff-confirm";

/**
 * জমা আটকে থাকলে page ছাড়ার আগে জিজ্ঞেস করা। শুধু জমা হওয়া বাকি থাকলে না: অন্য page-এ গেলেও সেটা পেছনে শেষ হয়।
 * Tab বন্ধ বা reload ধরে form-এর নিজের saver। `children`: ছাড়লে লেখার কী হবে।
 */
export function LeaveGuard({ isStuck, children }: { isStuck: boolean; children: ReactNode }) {
  const t = useTranslations("CourseAdmin.leave");
  const router = useRouter();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!isStuck) return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || link.origin !== location.origin || link.pathname === location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(link.pathname + link.search);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [isStuck]);

  if (!target) return null;
  return (
    <StaffConfirm
      title={t("title")}
      confirmLabel={t("go")}
      cancelLabel={t("stay")}
      onConfirm={async () => {
        router.push(target);
        return null;
      }}
      onClose={() => setTarget(null)}
    >
      <p>{children}</p>
    </StaffConfirm>
  );
}
