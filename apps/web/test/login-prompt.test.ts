import { beforeEach, describe, expect, it, vi } from "vitest";
import { findMissing, getLoginPrompt, toCookie } from "@/lib/api/login-prompt";

const now = vi.hoisted(() => ({ user: null as unknown, profile: undefined as unknown, grades: null as unknown, cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (now.cookie === undefined ? undefined : { value: now.cookie }) }) }));
vi.mock("@/lib/api/session", () => ({ usesApi: () => true, getSession: async () => ({ user: now.user }) }));
vi.mock("@/lib/api/me", () => ({ loadMyProfile: async () => now.profile }));
vi.mock("@/lib/public-site", () => ({ getGrades: async () => now.grades }));

const ssc = { id: "1", slug: "ssc" };
const chosen = (grade: unknown) => ({ state: "ok", data: { grade } });

describe("what a student is asked after logging in", () => {
  beforeEach(() => void Object.assign(now, { user: { staff: null, mascot: null }, profile: chosen(null), grades: [ssc], cookie: undefined }));

  it("is the character and the class, or only the one that is missing", async () => {
    expect(await findMissing()).toEqual({ asksMascot: true, grades: [ssc] });
    now.profile = chosen(ssc);
    expect(await findMissing()).toEqual({ asksMascot: true, grades: [] });
    now.user = { staff: null, mascot: "boy" };
    expect(await findMissing()).toBeNull();
    now.profile = chosen(null);
    expect(await findMissing()).toEqual({ asksMascot: false, grades: [ssc] });
  });

  it("is nothing for staff", async () => {
    now.user = { staff: { role: "editor" }, mascot: null };
    expect(await findMissing()).toBeNull();
  });

  it("is not the class when it is unknown whether one was chosen, or there is none to choose", async () => {
    now.user = { staff: null, mascot: "girl" };
    now.profile = { state: "failed" };
    expect(await findMissing()).toBeNull();
    Object.assign(now, { profile: chosen(null), grades: [] });
    expect(await findMissing()).toBeNull();
  });

  it("comes once, for what the login found missing", async () => {
    expect(await getLoginPrompt()).toBeNull();
    for (const prompt of [
      { asksMascot: true, grades: [ssc] },
      { asksMascot: true, grades: [] },
      { asksMascot: false, grades: [ssc] },
    ]) {
      now.cookie = toCookie(prompt as never);
      expect(await getLoginPrompt()).toEqual(prompt);
    }
  });
});
