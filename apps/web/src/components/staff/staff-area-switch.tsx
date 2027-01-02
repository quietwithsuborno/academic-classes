import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { chipOff, chipOn, focusRing } from "@/components/common/buttons";
import { routes } from "@/config/site";
import { cn } from "@/lib/utils";

export type StaffArea = "questionBank" | "admin";

/**
 * Staff-এর দুই অংশের button পাশাপাশি: প্রশ্নব্যাংক, তারপর Admin। যেটায় আছেন সেটা ভরা pink (D-311)।
 * এক অংশ থেকে অন্যটায় যাওয়ার পথ: tablet থেকে উপরের বারে, phone-এ ☰ menu-র শুরুতে (D-328)।
 */
export async function StaffAreaSwitch({ area, adminHref, className }: { area: StaffArea; adminHref: string; className?: string }) {
  const t = await getTranslations("Staff.areas");
  const links = [
    { key: "questionBank", href: routes.questionBank },
    { key: "admin", href: adminHref },
  ] as const;

  return (
    <nav aria-label={t("label")} className={className}>
      <ul className="flex gap-2">
        {links.map((link) => (
          <li key={link.key} className="flex-1">
            <Link
              href={link.href}
              aria-current={link.key === area ? "true" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-center rounded-full px-4 text-[15px] whitespace-nowrap transition-colors lg:px-5 lg:text-base",
                focusRing,
                link.key === area ? chipOn : cn(chipOff, "font-medium"),
              )}
            >
              {t(link.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
