import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAhead, outcomeOf, readMoment, readTaka } from "@/lib/payment-check";

describe("the amount that staff type", () => {
  it.each([
    ["2300", 2300],
    ["২,৩০০", 2300],
    [" ৳ ১ ৪০০ ", 1400],
    ["1000000", 1_000_000],
  ])("reads %s", (text, taka) => expect(readTaka(text)).toBe(taka));

  it.each(["", "0", "-5", "12.50", "১২টা", "1000001", "1e3"])("does not guess at %j", (text) =>
    expect(readTaka(text)).toBeNull(),
  );
});

describe("what happens to an order when its money is confirmed", () => {
  it("opens the courses for the full price or more", () => {
    expect(outcomeOf(1400, { totalTaka: 1400, ownsAll: false })).toBe("settled");
    expect(outcomeOf(1500, { totalTaka: 1400, ownsAll: false })).toBe("settled");
  });
  it("opens nothing for less, also when the student has the courses", () => {
    expect(outcomeOf(1399, { totalTaka: 1400, ownsAll: false })).toBe("underpaid");
    expect(outcomeOf(1399, { totalTaka: 1400, ownsAll: true })).toBe("underpaid");
  });
  it("says when the student has them already", () =>
    expect(outcomeOf(1400, { totalTaka: 1400, ownsAll: true })).toBe("alreadyOwned"));
});

describe("when the money came", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-29T12:00:00Z") }));
  afterEach(() => vi.useRealTimers());

  it("is read as the time in Bangladesh, whatever the computer says", () =>
    expect(Date.parse(readMoment("2026-12-29", "18:30")!)).toBe(Date.parse("2026-12-29T12:30:00Z")));
  it("needs the date and the time", () => {
    expect(readMoment("2026-12-29", "")).toBeNull();
    expect(readMoment("", "18:30")).toBeNull();
  });
  it("may be a little ahead, for a clock that is fast", () => {
    expect(isAhead("2026-12-29T12:04:00Z")).toBe(false);
    expect(isAhead("2026-12-29T12:06:00Z")).toBe(true);
  });
});
