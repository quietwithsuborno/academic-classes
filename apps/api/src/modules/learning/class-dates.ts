import { type Schedule, weekDays } from "@academic-classes/contracts/learning";

const DAY = 24 * 60 * 60 * 1000;

type DatedLecture = { opensAt: Date | null; opensAtByHand: boolean };

/**
 * When each lecture of a course opens. Lectures get the weekly classes one by one, in the order of
 * the syllabus. A time typed by hand stays, and still uses up its class, so the others do not move.
 *
 * `now` is for a course that has been on the site: a lecture that is open there keeps its time, and
 * the others get the classes after the last open one. Leave it empty for a draft. Nobody has seen
 * that, so a wrong start date can still be put right.
 */
export function classDates(
  lectures: DatedLecture[],
  schedule: Schedule | null,
  now: Date | null,
): (Date | null)[] {
  const isOpen = ({ opensAt }: DatedLecture) => now !== null && opensAt !== null && opensAt <= now;
  const lastOpen = lectures
    .filter(isOpen)
    .reduce((latest, { opensAt }) => Math.max(latest, opensAt?.getTime() ?? 0), 0);
  const classes = schedule && weeklyClasses(schedule, lastOpen);

  return lectures.map((lecture) => {
    if (isOpen(lecture)) return lecture.opensAt;
    const next = classes?.next().value ?? null;
    return lecture.opensAtByHand ? lecture.opensAt : next;
  });
}

function* weeklyClasses({ startsOn, time, days }: Schedule, after: number) {
  const classDays = new Set(days.map((day) => weekDays.indexOf(day)));
  // Dhaka is always six hours ahead of UTC.
  const first = Date.parse(`${startsOn}T${time}:00+06:00`);
  // Counts from Saturday, like weekDays.
  const firstDay = (new Date(`${startsOn}T00:00:00Z`).getUTCDay() + 1) % 7;
  for (let day = 0; ; day += 1) {
    const at = first + day * DAY;
    if (at > after && classDays.has((firstDay + day) % 7)) yield new Date(at);
  }
}
