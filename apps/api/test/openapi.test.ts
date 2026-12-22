import { errorResponseSchema } from "@academic-classes/contracts/errors";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { Controller, Get, type Type } from "@nestjs/common";
import { afterEach, expect, it } from "vitest";
import { z } from "zod";
import { Public } from "../src/http/access.js";
import { Answers } from "../src/http/answers.js";
import { buildOpenApi } from "../src/http/openapi.js";
import { startApp } from "./start-app.js";

const personSchema = z.object({ name: z.string() });

@Public()
@Controller("sample")
class DescribedController {
  @Answers(personSchema)
  @Get("extra")
  extra() {
    return { name: "Rahim", password: "hunter2" };
  }

  @Answers(personSchema)
  @Get("wrong")
  wrong() {
    return { name: 5 };
  }
}

@Public()
@Controller("sample")
class ForgottenController {
  @Get("forgotten")
  forgotten() {
    return { ok: true };
  }
}

let running: Awaited<ReturnType<typeof startApp>> | undefined;
afterEach(async () => {
  await running?.app.close();
  running = undefined;
});

async function start(controller: Type) {
  const { appUrl } = await createTestDatabase();
  const settings = { DATABASE_URL: appUrl, VALKEY_URL: testValkeyUrl() };
  running = await startApp(settings, { controllers: [controller] });
  return running;
}

it("sends only what the schema of the answer names", async () => {
  const { app, url } = await start(DescribedController);
  const extra = await fetch(`${url}/api/v1/sample/extra`);
  expect(await extra.json()).toEqual({ name: "Rahim" });

  const wrong = await fetch(`${url}/api/v1/sample/wrong`);
  expect(wrong.status).toBe(500);
  expect(errorResponseSchema.parse(await wrong.json()).error.code).toBe("INTERNAL");

  const operation = buildOpenApi(app).paths["/api/v1/sample/extra"]?.get;
  expect(operation?.responses["200"]).toMatchObject({
    content: { "application/json": { schema: { properties: { name: { type: "string" } } } } },
  });
  expect(operation?.responses.default).toBeDefined();
});

it("refuses to describe a route that does not say what it answers", async () => {
  const { app } = await start(ForgottenController);
  expect(() => buildOpenApi(app)).toThrow("GET /api/v1/sample/forgotten");
});
