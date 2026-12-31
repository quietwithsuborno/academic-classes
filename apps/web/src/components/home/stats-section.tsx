import { getLocale, getTranslations } from "next-intl/server";
import {
  BookOpenIcon,
  PresentationIcon,
  UsersIcon,
  VideoIcon,
  type LucideIcon,
} from "lucide-react";
import { defaultLocale, isLocale } from "@/i18n/config";
import { CountUp } from "@/components/common/count-up";
import { getNumberLocale } from "@/lib/format";
import { getStats } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import type { StatKey } from "@/lib/types";

const icons: Record<StatKey, LucideIcon> = {
  students: UsersIcon,
  courses: BookOpenIcon,
  mentors: PresentationIcon,
  videoLectures: VideoIcon,
};

/** Icon-এর পেছনের নরম রং, ক্রম ধরে */
const tints = ["bg-tint-violet", "bg-tint-yellow", "bg-tint-blue", "bg-tint-mint"];

/** Desktop-এ যতগুলো সংখ্যা, তত কলাম */
const columns: Record<number, string> = { 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

// "সংখ্যায় আমরা" (Spec section 5) — wireframe 01 ও 02।
// Mobile: ২×২ আলাদা card, শুধু সংখ্যা আর লেখা।
// Desktop: একটা সাদা card-এ ৪ ঘর পাশাপাশি, প্রতিটায় icon; card-টা hero-র নিচের
// কিনারায় একটু উঠে বসে (-mt-7)।
// id="stats": পরে mobile-এর ভাসমান button এই section দেখা গেলে উঠে আসবে (B-02)।
export async function StatsSection() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Stats");
  const stats = await getStats();

  // সংখ্যা না থাকলেও দাগটা থাকে: ভাসমান button এটা দেখেই ওঠে
  if (stats.length === 0) return <div id="stats" />;

  return (
    <section
      id="stats"
      aria-label={t("sectionLabel")}
      className="relative z-10 mx-auto max-w-page px-4 pt-5 lg:-mt-12 lg:px-6 lg:pt-0"
    >
      <ul
        className={cn(
          "grid grid-cols-2 gap-2.5 lg:gap-0 lg:rounded-[32px] lg:bg-card lg:shadow-(--clay-shadow)",
          columns[stats.length] ?? "lg:grid-cols-1"
        )}
      >
        {stats.map((stat, index) => {
          const Icon = icons[stat.key];
          return (
            <li
              key={stat.key}
              className="flex clay border bg-card p-3.5 max-lg:last:odd:col-span-2 lg:items-center lg:gap-3.5 lg:rounded-none lg:border-0 lg:border-r-2 lg:border-border/60 lg:bg-transparent lg:shadow-none lg:px-[26px] lg:py-[22px] lg:last:border-r-0"
            >
              <span
                aria-hidden="true"
                className={cn("hidden size-14 shrink-0 place-items-center rounded-[19px] text-secondary-foreground lg:grid", tints[index % tints.length])}
              >
                <Icon className="size-6" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="font-heading text-[25px] leading-tight font-bold lg:text-[30px]">
                  {/* key={locale}: ভাষা বদলালে নতুন করে বসে, নতুন অঙ্কে গোনে */}
                  <CountUp
                    key={locale}
                    value={stat.value}
                    numberLocale={getNumberLocale(locale)}
                    suffix="+"
                  />
                </span>
                <span className="text-sm text-muted-foreground lg:text-[15px]">
                  {t(stat.key)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
