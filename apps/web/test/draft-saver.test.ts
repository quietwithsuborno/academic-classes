import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DraftSaver, type Snapshot } from "@/lib/draft-saver";

type Form = { name: string };
/** One draft at a server that counts versions the way the API does. */
function setUp() {
  const server = { draftVersion: 0, name: "old", waiting: false, answer: "ok" as "ok" | "offline" | "FORBIDDEN" };
  const sent: string[] = [];
  const snapshot = (): Snapshot<Form> => ({ version: 1, draftVersion: server.draftVersion, form: { name: server.name }, waiting: server.waiting });
  const refused = (code: "VERSION_CONFLICT" | "FORBIDDEN" | null, reached = true) => ({ ok: false as const, reached, code, error: null });
  const saver = new DraftSaver<Form, Form>(snapshot(), {
    read: ({ name }) => ({ value: { name: name.trim() }, held: name.length > 10 }),
    save: async (draftVersion, { name }) => {
      if (server.answer === "offline") return refused(null, false);
      if (server.answer === "FORBIDDEN") return refused("FORBIDDEN");
      if (draftVersion !== server.draftVersion) return refused("VERSION_CONFLICT");
      sent.push(name);
      Object.assign(server, { name, waiting: true, draftVersion: draftVersion + 1 });
      return { ok: true, data: snapshot() };
    },
    load: async () => ({ ok: true, data: snapshot() }),
  });
  return { server, sent, saver, snapshot };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a form that saves itself", () => {
  it("waits until the person stops typing", async () => {
    const { saver, sent } = setUp();
    for (const name of ["n", "ne", "new"]) saver.edit({ name });
    await vi.advanceTimersByTimeAsync(900);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(sent).toEqual(["new"]);
    expect(saver.getState()).toMatchObject({ waiting: true, sync: "idle", draftVersion: 1 });
    expect(saver.isUnsaved()).toBe(false);
  });

  it("does not send text that is too long, and does not call it saved", async () => {
    const { saver, sent } = setUp();
    saver.edit({ name: "much too long a name" });
    await saver.save();
    expect([sent, saver.isUnsaved()]).toEqual([[], true]);
    expect(await saver.act(() => Promise.reject(new Error("must not run")))).toBe("unsaved");
  });

  it("keeps trying without internet, but not when it was refused", async () => {
    const { saver, sent, server } = setUp();
    server.answer = "offline";
    saver.edit({ name: "a" });
    await saver.save();
    expect(saver.getState().sync).toBe("offline");
    server.answer = "ok";
    await vi.advanceTimersByTimeAsync(5000);
    expect([sent, saver.getState().sync]).toEqual([["a"], "idle"]);
    server.answer = "FORBIDDEN";
    saver.edit({ name: "b" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect([sent, saver.getState().sync]).toEqual([["a"], "refused"]);
  });

  it("never writes over someone else, and opens the newest when asked", async () => {
    const { saver, sent, server } = setUp();
    Object.assign(server, { name: "theirs", draftVersion: 5, waiting: true });
    saver.edit({ name: "mine" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect([saver.getState().sync, saver.getState().form.name, sent]).toEqual(["conflict", "mine", []]);
    expect(await saver.openNewest()).toBe(true);
    expect(saver.getState()).toMatchObject({ sync: "idle", form: { name: "theirs" }, draftVersion: 5 });
    saver.edit({ name: "next" });
    await saver.save();
    expect(sent).toEqual(["next"]);
  });

  it("keeps what is typed while the changes go on the site", async () => {
    const { saver, server, snapshot } = setUp();
    saver.edit({ name: "a" });
    const result = await saver.act(async () => {
      saver.edit({ name: "ab" });
      Object.assign(server, { waiting: false, draftVersion: 0 });
      return { ok: true, data: snapshot() };
    });
    expect([result, saver.getState().form.name]).toEqual(["done", "ab"]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(server).toMatchObject({ name: "ab", waiting: true });
  });
});
