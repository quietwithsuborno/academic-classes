import "reflect-metadata";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { Body, Controller, Post } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { AppModule } from "../src/app.module.js";
import { parseEnv } from "../src/config/env.js";
import { configureApp } from "../src/configure-app.js";

const countSchema = z.object({ count: z.coerce.number().min(1) });

@Controller("echo")
class EchoController {
  @Post()
  echo(@Body({ schema: countSchema }) body: z.infer<typeof countSchema>) {
    return body;
  }
}

async function startApp(settings: { DATABASE_URL: string; VALKEY_URL: string }) {
  const env = parseEnv({ NODE_ENV: "test", LOG_LEVEL: "fatal", ...settings });
  const app = await NestFactory.create<NestExpressApplication>(
    { ...AppModule.forRoot(env), controllers: [EchoController] },
    { logger: false },
  );
  configureApp(app);
  await app.listen(0, "127.0.0.1");
  return { app, url: await app.getUrl() };
}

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

  it("checks request data against the schema", async () => {
    const post = (body: unknown) =>
      fetch(`${running.url}/echo`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const accepted = await post({ count: "5", extra: true });
    expect(accepted.status).toBe(201);
    expect(await accepted.json()).toEqual({ count: 5 });
    expect((await post({ count: 0 })).status).toBe(400);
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
  });
});
