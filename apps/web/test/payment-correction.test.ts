import { describe, expect, it } from "vitest";
import { correctionOf, readOrderNumber, splitCourses } from "@/lib/payment-correction";

describe("the order number that staff type", () => {
  it.each(["AC-1040", "ac1040", " AC 1040 ", "1040", "১০৪০", "AC-১০৪০"])("is understood as %j", (text) =>
    expect(readOrderNumber(text)).toBe("AC-1040"),
  );
  it.each(["", "AC-", "0", "AC-0140", "AB-1040", "10a", "-5"])("is not guessed from %j", (text) =>
    expect(readOrderNumber(text)).toBeNull(),
  );
});

describe("what is asked of the API", () => {
  it("is complete, or nothing", () => {
    expect(correctionOf("move", "AC-1040")).toEqual({ kind: "moved", toOrder: "AC-1040" });
    expect(correctionOf("unknown", "AC-1040")).toEqual({ kind: "moved", toOrder: null });
    expect(correctionOf("never", "AC-1040")).toEqual({ kind: "neverCame" });
    // Without a number, "move" must never become "set aside".
    expect(correctionOf("move", null)).toBeNull();
    expect(correctionOf(null, "AC-1040")).toBeNull();
  });
});

describe("which courses close", () => {
  const course = (id: string, staysOpen = false) => ({ id, title: { bn: id }, staysOpen });
  const person = (id: string) => ({ id, name: id, email: `${id}@example.com` });
  const from = { orderNumber: "AC-1", student: person("a"), courses: [course("physics"), course("chemistry", true)] };
  const to = (student: string) => ({ orderNumber: "AC-2", student: person(student), courses: [course("physics")], totalTaka: 1, proof: null });
  const ids = (preview: Parameters<typeof splitCourses>[0]) => {
    const { closing, staying } = splitCourses(preview);
    return [closing.map(({ id }) => id), staying.map(({ id }) => id)];
  };

  it("are those the student has in no other way", () => {
    expect(ids({ from, to: null })).toEqual([["physics"], ["chemistry"]]);
    expect(ids({ from, to: to("b") })).toEqual([["physics"], ["chemistry"]]);
    expect(ids({ from: null, to: to("b") })).toEqual([[], []]);
  });
  it("are not those that the same student gets with the other order", () =>
    expect(ids({ from, to: to("a") })).toEqual([[], ["physics", "chemistry"]]));
});
