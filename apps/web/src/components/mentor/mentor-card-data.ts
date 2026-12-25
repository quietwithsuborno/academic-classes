import { routes } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import type { Mentor, SiteDisplay } from "@/lib/types";
import type { MentorCardData } from "./mentor-card";

/** মেন্টর card-এর লেখা চালু ভাষায় (Home, P-03, P-04, P-12 — সব জায়গায় একই card, ML-B02) */
export function toMentorCard(mentor: Mentor, locale: Locale, display: Pick<SiteDisplay, "mentor">): MentorCardData {
  return {
    id: mentor.id,
    name: localize(mentor.name, locale),
    subject: localize(mentor.subject, locale),
    university: display.mentor.showUniversity ? localize(mentor.university, locale) : null,
    photoUrl: mentor.photoUrl,
    href: routes.mentorDetail(mentor.slug),
  };
}
