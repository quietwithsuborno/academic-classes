import type { Schedule } from "@academic-classes/contracts/learning";
import { describe, expect, it } from "vitest";
import { classDates } from "../src/modules/learning/class-dates.js";
import { matchSubjects } from "../src/modules/learning/subject-match.js";

// 2 January 2027 is a Saturday.
const schedule: Schedule = { startsOn: "2027-01-02", time: "19:00", days: ["saturday", "tuesday"] };
const open = (day: string) => ({ opensAt: new Date(`${day}T13:00:00Z`), opensAtByHand: false });
const typed = (day: string) => ({ ...open(day), opensAtByHand: true });
const none = { opensAt: null, opensAtByHand: false };
const days = (...args: Parameters<typeof classDates>) =>
  classDates(...args).map((date) => date?.toISOString().slice(0, 10) ?? null);

describe("the dates of the lectures", () => {
  it("are the weekly classes, at the time in Dhaka", () => {
    expect(classDates([none, none, none], schedule, null)).toEqual([
      new Date("2027-01-02T19:00:00+06:00"),
      new Date("2027-01-05T19:00:00+06:00"),
      new Date("2027-01-09T19:00:00+06:00"),
    ]);
  });

  it.each([
    ["friday", "2027-01-08"],
    ["sunday", "2027-01-03"],
    ["saturday", "2027-01-02"],
  ] as const)("start at the first %s", (day, first) => {
    expect(days([none], { ...schedule, days: [day] }, null)).toEqual([first]);
  });

  it("are right just after midnight, when it is still yesterday in London", () => {
    const [first] = classDates([none], { ...schedule, time: "00:30" }, null);
    expect(first).toEqual(new Date("2027-01-02T00:30:00+06:00"));
  });

  it("leave a typed time alone, and the others do not move", () => {
    expect(days([none, typed("2027-01-07"), none], schedule, null)).toEqual([
      "2027-01-02",
      "2027-01-07",
      "2027-01-09",
    ]);
  });

  it("are empty without weekly classes, except the typed ones", () => {
    expect(days([open("2027-01-02"), typed("2027-01-07")], null, null)).toEqual([
      null,
      "2027-01-07",
    ]);
  });

  it("never change for a lecture that is open on the site", () => {
    const now = new Date("2027-01-06T00:00:00Z");
    const lectures = [none, open("2027-01-02"), open("2027-01-05"), open("2027-01-09")];
    const later = { ...schedule, startsOn: "2027-02-06" };
    expect(days(lectures, schedule, now)).toEqual([
      "2027-01-09",
      "2027-01-02",
      "2027-01-05",
      "2027-01-12",
    ]);
    expect(days(lectures, later, now).slice(1, 3)).toEqual(["2027-01-02", "2027-01-05"]);
    expect(days(lectures, null, now)).toEqual([null, "2027-01-02", "2027-01-05", null]);
  });

  it("can all be put right in a draft, also the ones in the past", () => {
    const wrong = [open("2025-01-04"), open("2025-01-07")];
    expect(days(wrong, schedule, null)).toEqual(["2027-01-02", "2027-01-05"]);
  });
});

describe("the subjects of another class", () => {
  const named = (...names: string[]) => names.map((bn) => ({ id: bn, name: { bn } }));
  const match = (from: string[], to: string[]) => [
    ...matchSubjects(named(...from), named(...to)).entries(),
  ];
  const ssc = ["পদার্থবিজ্ঞান", "রসায়ন", "আইসিটি"];
  const hsc = ["পদার্থবিজ্ঞান ১ম পত্র", "পদার্থবিজ্ঞান ২য় পত্র", "আইসিটি"];

  it("are found by name, each only once", () => {
    expect(match(hsc, ssc)).toEqual([
      ["আইসিটি", "আইসিটি"],
      ["পদার্থবিজ্ঞান ১ম পত্র", "পদার্থবিজ্ঞান"],
    ]);
    expect(match(["পদার্থবিজ্ঞান ২য় পত্র"], ["পদার্থবিজ্ঞান (এসএসসি)"])).toHaveLength(1);
    expect(match(ssc, hsc)).toEqual([
      ["আইসিটি", "আইসিটি"],
      ["পদার্থবিজ্ঞান", "পদার্থবিজ্ঞান ১ম পত্র"],
    ]);
  });

  it("are found however the letter was typed", () => {
    // The same letter as one character, and as two.
    const [one, two] = ["\u09df", "\u09af\u09bc"].map((ya) => `রসা${ya}ন`);
    expect(match([`${one} ২\u09df পত্র`], [`${two}`])).toHaveLength(1);
  });

  it("are not guessed", () => {
    expect(match(["গণিত"], ["উচ্চতর গণিত", "পদার্থবিজ্ঞান"])).toEqual([]);
  });
});
