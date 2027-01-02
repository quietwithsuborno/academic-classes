import { readFileSync } from "node:fs";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { describeEntry, type HistoryEntry, type HistoryWords } from "@/lib/history";
import bn from "../messages/bn.json";
import en from "../messages/en.json";

const words: HistoryWords = {
  name: (id) => `N(${String(id)})`,
  text: (value) => value?.bn ?? "-",
  role: (role) => role,
  permission: (permission) => permission,
  price: (taka) => `৳${taka}`,
  provider: (provider) => provider,
  fields: (fields) => fields.join("+"),
};
const entry = (action: string, details: Record<string, unknown> = {}, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  action,
  actor: { id: "boss", name: "Boss" },
  targetType: "course",
  targetId: "x",
  details,
  ...more,
});
const plain = { b: (chunks: string) => chunks };
const say = (one: HistoryEntry, locale: "bn" | "en" = "bn") => {
  const { key, values } = describeEntry(one, words);
  const t = createTranslator({ locale, messages: locale === "bn" ? bn : (en as unknown as typeof bn), namespace: "MemberAdmin.log.say", onError: (error) => { throw error; } });
  return t.markup(key, { ...values, ...plain });
};

/** API-র তালিকা থেকে, যাতে নতুন কাজ যোগ হলে এখানে ধরা পড়ে */
const contract = readFileSync(new URL("../../../packages/contracts/src/staff.ts", import.meta.url), "utf8");
const actions = [...(/auditActions = \[([^\]]+)\]/.exec(contract)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);

describe("the history of staff", () => {
  it("has a sentence for everything the API writes down", () => {
    expect(actions.length).toBeGreaterThanOrEqual(40);
    for (const action of actions) {
      expect(describeEntry(entry(action), words).key, action).not.toBe("other");
      for (const locale of ["bn", "en"] as const) expect(say(entry(action), locale), action).not.toMatch(/[{}<>]/);
    }
  });

  it("does not break on something it does not know", () => {
    expect(say(entry("moon.moved"))).toContain("moon.moved");
  });

  it("has every sentence in both languages, with the same values", () => {
    const slots = (text: string) => [...new Set([...text.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1]))].sort();
    const [first, second]: Record<string, string>[] = [bn.MemberAdmin.log.say, en.MemberAdmin.log.say];
    expect(Object.keys(first)).toEqual(Object.keys(second));
    for (const key of Object.keys(first)) expect(slots(first[key]), key).toEqual(slots(second[key]));
  });

  it("says what really happened", () => {
    expect(say(entry("user.roleChanged", { from: "editor", to: null }))).toBe("N(x)-কে staff থেকে সরিয়েছেন");
    expect(say(entry("user.roleChanged", { from: "editor", to: "teacher" }))).toBe("N(x)-কে editor থেকে teacher করেছেন");
    expect(say(entry("user.permissionChanged", { permission: "qb.approve", from: true, to: false }))).toBe("N(x)-এর qb.approve বন্ধ করেছেন");
    expect(say(entry("user.contactChanged", { fields: ["phone"] }, { targetId: "boss" }))).toBe("নিজের phone বদলেছেন");
    expect(say(entry("course.priceChanged", { from: 1500, to: 1800 }))).toBe("N(x)-এর দাম ৳1500 থেকে ৳1800 করেছেন");
    expect(say(entry("course.priceChanged", { from: null, to: 0 }))).toBe("N(x)-এর দাম ঠিক করেছেন: ৳0");
    expect(say(entry("course.teacherAssigned", { userId: "t" }))).toBe("N(t)-কে কোর্স দিয়েছেন: N(x)");
    expect(say(entry("syllabus.changed", { added: "chapters", count: 3 }))).toContain("৩টা অধ্যায়");
    expect(say(entry("syllabus.removed", { part: "lecture", title: { bn: "ভেক্টর" } }))).toContain("“ভেক্টর” লেকচার");
    expect(say(entry("mentor.changed", { from: null, to: {} }, { targetType: "mentor" }))).toContain("যোগ করেছেন");
    expect(say(entry("payment.confirmed", { orderNumber: "AC-1", amountTaka: 5, outcome: "underpaid" }))).toContain("চালু হয়নি");
    const correction = { orderNumber: "AC-1", amountTaka: 5 };
    expect(say(entry("correction.made", { ...correction, kind: "moved", toOrder: "AC-2" }))).toBe("AC-1 অর্ডারের ৳5 পেমেন্ট AC-2 অর্ডারে সরিয়েছেন");
    expect(say(entry("correction.made", { ...correction, kind: "moved", toOrder: null }))).toContain("সরিয়ে রেখেছেন");
    expect(say(entry("correction.made", { ...correction, kind: "neverCame", toOrder: null }))).toContain("আসেনি");
  });
});
