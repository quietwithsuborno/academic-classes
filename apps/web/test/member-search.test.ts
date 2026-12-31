import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findInvitations, memberFilterParams, readMemberFilter } from "@/lib/member-search";
import { formatDayMonthOf, formatRecentMoment } from "@/lib/schedule-format";

describe("the search of staff", () => {
  it("reads what it writes in the address, and ignores what it does not know", () => {
    const filter = { search: "a b", role: "editor", waiting: true } as const;
    expect(readMemberFilter(Object.fromEntries(new URLSearchParams(memberFilterParams(filter))))).toEqual(filter);
    expect(readMemberFilter({ role: "boss", show: "x", search: "  " })).toEqual({ waiting: false });
    // The site takes `login` out of every address: it is how a Google login ends.
    expect(memberFilterParams({ waiting: true })).not.toContain("login");
    expect(memberFilterParams({ waiting: false })).toBe("");
  });

  it("finds invitations like the API finds staff", () => {
    const one = { email: "new@gmail.com", phone: "01712345678", role: "editor" } as const;
    const two = { email: "other@gmail.com", phone: null, role: "teacher" } as const;
    const find = (search?: string, role?: "editor" | "teacher") => findInvitations([one, two], { search, role, waiting: true });
    expect(find()).toEqual([one, two]);
    for (const search of ["NEW", "+88 ০১৭১২-৩৪", "5678"]) expect(find(search)).toEqual([one]);
    expect(find(undefined, "teacher")).toEqual([two]);
    expect(find("new", "teacher")).toEqual([]);
  });
});

describe("dates in the list of staff", () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date("2027-01-02T04:00:00Z") }));
  afterEach(() => void vi.useRealTimers());

  it("says today, yesterday, or which day", () => {
    expect(formatRecentMoment("2027-01-02T03:30:00Z", "bn")).toBe("আজ, সকাল ৯:৩০");
    // 11 at night in Dhaka, the day before
    expect(formatRecentMoment("2027-01-01T17:00:00Z", "bn")).toBe("গতকাল, রাত ১১:০০");
    expect(formatRecentMoment("2027-01-02T03:30:00Z", "en")).toMatch(/^Today, 9:30\sAM$/);
    expect(formatRecentMoment("2026-12-29T10:20:00Z", "bn")).toContain("২০২৬");
  });

  it("puts every Bangla month in the right form", () => {
    const months = Array.from({ length: 12 }, (_, month) => formatDayMonthOf(new Date(Date.UTC(2027, month, 5)).toISOString(), "bn").split(" ")[1]);
    expect(months).toEqual(
      ["জানুয়ারির", "ফেব্রুয়ারির", "মার্চের", "এপ্রিলের", "মের", "জুনের", "জুলাইয়ের", "আগস্টের", "সেপ্টেম্বরের", "অক্টোবরের", "নভেম্বরের", "ডিসেম্বরের"].map((name) =>
        name.normalize("NFC"),
      ),
    );
  });
});
