import { MentorCard, type MentorCardData } from "@/components/mentor/mentor-card";
import { courseDetailSettings } from "@/config/site";
import { ShowMore } from "./show-more";
import { showMoreItemClass } from "./show-more-item";

// মেন্টর tab-এর ভেতর (C-B15; wireframe 02, 08): "[N] জন মেন্টর", খাড়া card-এর grid
// (mobile ২, desktop ৪ কলাম), প্রথম সারির পরে বাকিরা "সব মেন্টর দেখুন (+N)"-এ।
export function CourseMentors({
  mentors,
  countText,
  labels,
}: {
  mentors: MentorCardData[];
  countText: string;
  labels: { moreMobile: string; moreDesktop: string; less: string };
}) {
  const preview = courseDetailSettings.mentorPreview;
  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">{countText}</p>
      <ShowMore
        labels={labels}
        hiddenCount={{
          mobile: Math.max(0, mentors.length - preview.mobile),
          desktop: Math.max(0, mentors.length - preview.desktop),
        }}
      >
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {mentors.map((mentor, index) => (
            <li key={mentor.id} className={showMoreItemClass(index, preview)}>
              <MentorCard mentor={mentor} compact />
            </li>
          ))}
        </ul>
      </ShowMore>
    </>
  );
}
