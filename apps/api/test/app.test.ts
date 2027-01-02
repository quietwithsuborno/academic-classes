import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startApp } from "./start-app.js";

describe("with its services running", () => {
  let running: Awaited<ReturnType<typeof startApp>>;

  beforeAll(async () => {
    const { appUrl } = await createTestDatabase();
    running = await startApp({ DATABASE_URL: appUrl, VALKEY_URL: testValkeyUrl() });
  });
  afterAll(() => running?.app.close());

  it("is live and ready", async () => {
    expect((await fetch(`${running.url}/health/live`)).status).toBe(200);
    const ready = await fetch(`${running.url}/health/ready`);
    expect(ready.status).toBe(200);
    expect(await ready.json()).toEqual({
      status: "ok",
      checks: { database: "up", valkey: "up" },
    });
  });

  it("gives every request its own id and does not name the framework", async () => {
    const [first, second] = await Promise.all([
      fetch(`${running.url}/health/live`),
      fetch(`${running.url}/health/live`),
    ]);
    expect(first.headers.get("x-request-id")).toBeTruthy();
    expect(first.headers.get("x-request-id")).not.toBe(second.headers.get("x-request-id"));
    expect(first.headers.get("x-powered-by")).toBeNull();
  });
});

describe("while its services are down", () => {
  let running: Awaited<ReturnType<typeof startApp>>;

  beforeAll(async () => {
    // Nothing listens on port 1.
    running = await startApp({
      DATABASE_URL: "postgresql://u:p@127.0.0.1:1/db",
      VALKEY_URL: "redis://127.0.0.1:1",
    });
  });
  afterAll(() => running?.app.close());

  it("stays live but reports that it is not ready", async () => {
    expect((await fetch(`${running.url}/health/live`)).status).toBe(200);
    const ready = await fetch(`${running.url}/health/ready`);
    expect(ready.status).toBe(503);
    expect(await ready.json()).toEqual({
      status: "unavailable",
      checks: { database: "down", valkey: "down" },
    });
    const work = await fetch(`${running.url}/health/work`);
    expect(work.status).toBe(503);
    expect(await work.json()).toEqual({ status: "unavailable" });
  });
});
