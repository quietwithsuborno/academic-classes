import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRightIcon } from "lucide-react";
import { HOME_MENTOR_LIMIT, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { getDisplay, getMentors } from "@/lib/public-site";
import { MentorCard } from "@/components/mentor/mentor-card";
import { toMentorCard } from "@/components/mentor/mentor-card-data";
import { cn } from "@/lib/utils";
import { outlineButtonLg } from "@/components/common/buttons";

// "আমাদের মেন্টর" (Spec 2.3 #8; wireframe 01, 02)।
// পুরোটা server component: click-এ কোনো state বদলায় না, card-গুলো শুধু link।
export async function MentorsSection() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Mentors");

  const [loaded, display] = await Promise.all([getMentors(), getDisplay()]);
  const mentors = display.home.showMentors ? (loaded ?? []).slice(0, HOME_MENTOR_LIMIT) : [];
  if (mentors.length === 0) return null;

  return (
    <section aria-labelledby="mentors-heading" className="bg-band">
      <div className="reveal mx-auto max-w-page px-4 py-9 lg:px-6 lg:py-[72px]">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-3 lg:mb-5">
          <h2 id="mentors-heading" className="text-[26px] leading-tight font-bold lg:text-[36px]">
            {t("title")}
          </h2>
          <Link
            href={routes.mentors}
            className="hidden items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline lg:flex"
          >
            {t("viewAll")}
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
        </div>

        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
          {mentors.map((mentor) => (
            <li key={mentor.id}>
              <MentorCard mentor={toMentorCard(mentor, locale, display)} />
            </li>
          ))}
        </ul>

        {/* Mobile-এ নিচে পুরো চওড়া button; desktop-এ link শিরোনামের পাশে */}
        <Link
          href={routes.mentors}
          className={cn(outlineButtonLg, "mt-4 w-full lg:hidden")}
        >
          {t("viewAll")}
        </Link>
      </div>
    </section>
  );
}
