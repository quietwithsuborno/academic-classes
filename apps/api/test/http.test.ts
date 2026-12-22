import { errorResponseSchema } from "@academic-classes/contracts/errors";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { Body, Controller, Get, Post, Req, Res } from "@nestjs/common";
import type { Request, Response as ServerResponse } from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  LoggedIn,
  Public,
  RequirePermission,
  SuperAdminOnly,
} from "../src/http/access.js";
import { RateLimit } from "../src/http/rate-limit.guard.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";

const orderSchema = z.object({ items: z.array(z.object({ count: z.number().min(1) })) });

@Public()
@Controller("sample")
class SampleController {
  @Post("order")
  order(@Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>) {
    return body;
  }

  @Get("crash")
  crash() {
    throw new Error("password of the database is hunter2");
  }

  @Get("half")
  half(@Res() response: ServerResponse) {
    response.write("first half");
    throw new Error("broke in the middle");
  }

  @Get("ip")
  ip(@Req() request: Request) {
    return { ip: request.ip };
  }

  @RateLimit("login")
  @Get("limited")
  limited() {
    return { ok: true };
  }

  @LoggedIn()
  @Get("member")
  member() {
    return { secret: true };
  }

  @RequirePermission("qb.approve")
  @Get("approver")
  approver() {
    return { secret: true };
  }

  @SuperAdminOnly()
  @Get("owner")
  owner() {
    return { secret: true };
  }
}

const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
let running: Awaited<ReturnType<typeof startApp>>;
let services: { DATABASE_URL: string; VALKEY_URL: string };

beforeAll(async () => {
  services = { DATABASE_URL: (await createTestDatabase()).appUrl, VALKEY_URL: testValkeyUrl() };
  running = await startApp(
    { ...services, LOGIN_RATE_LIMIT_PER_MINUTE: "3", TRUSTED_PROXIES: "1" },
    { controllers: [SampleController], logger },
  );
});
afterAll(() => running?.app.close());

const get = (path: string, headers?: Record<string, string>) =>
  fetch(`${running.url}/api/v1/sample/${path}`, { headers });

const post = (body: string, headers: Record<string, string> = {}) =>
  fetch(`${running.url}/api/v1/sample/order`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: WEB_ORIGIN, ...headers },
    body,
  });

/** Checks the form every error must have, and returns what differs. */
async function readError(response: Response) {
  const { error } = errorResponseSchema.parse(await response.json());
  const { headers, status } = response;
  expect(error.requestId).toBe(headers.get("x-request-id"));
  expect(headers.get("cache-control")).toBe("no-store");
  return { status, code: error.code, ...(error.fields && { fields: error.fields }) };
}

describe("errors", () => {
  it("say which fields are wrong", async () => {
    const response = await post(JSON.stringify({ items: [{ count: 2 }, { count: 0 }] }));
    expect(await readError(response)).toEqual({
      status: 400,
      code: "VALIDATION",
      fields: [{ path: "items.1.count", code: "INVALID" }],
    });
  });

  it("have the same form for broken JSON, a body that is too large and an unknown address", async () => {
    expect(await readError(await post("{"))).toEqual({ status: 400, code: "VALIDATION" });
    expect(await readError(await post(JSON.stringify("x".repeat(200_000))))).toEqual({
      status: 413,
      code: "PAYLOAD_TOO_LARGE",
    });
    expect(await readError(await get("nothing-here"))).toEqual({ status: 404, code: "NOT_FOUND" });
  });

  it("keep the reason of an unexpected one in the log only", async () => {
    const response = await get("crash");
    const text = await response.clone().text();
    expect(text).not.toContain("hunter2");
    expect(await readError(response)).toEqual({ status: 500, code: "INTERNAL" });
    expect(logger.error).toHaveBeenCalledWith(
      {
        err: expect.objectContaining({ message: expect.stringContaining("hunter2") }),
        requestId: response.headers.get("x-request-id"),
      },
      "Request failed",
      "ApiExceptionFilter",
    );
  });

  it("cut off an answer that breaks in the middle", async () => {
    await expect(get("half").then((response) => response.text())).rejects.toThrow();
  });
});

describe("a change", () => {
  const order = JSON.stringify({ items: [{ count: 2 }] });

  it("is accepted from our web app", async () => {
    const response = await post(order);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ items: [{ count: 2 }] });
  });

  it.each(["https://evil.test", "https://web.test.evil.test", "http://web.test", "null"])(
    "is refused from %s",
    async (origin) => {
      expect(await readError(await post(order, { origin }))).toEqual({
        status: 403,
        code: "FORBIDDEN",
      });
    },
  );

  it("is refused when nobody says where it came from", async () => {
    const response = await fetch(`${running.url}/api/v1/sample/order`, { method: "POST" });
    expect(await readError(response)).toEqual({ status: 403, code: "FORBIDDEN" });
  });

  it("is not read from a form", async () => {
    const response = await post("items[0][count]=2", {
      "content-type": "application/x-www-form-urlencoded",
    });
    expect(await readError(response)).toMatchObject({ status: 400, code: "VALIDATION" });
  });
});

describe("access", () => {
  it.each(["member", "approver", "owner"])("is closed without a login: %s", async (path) => {
    expect(await readError(await get(path))).toEqual({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("must be decided for every route, or the API does not start", async () => {
    @Controller("forgotten")
    class ForgottenController {
      @Get()
      list() {
        return [];
      }
    }
    await expect(startApp(services, { controllers: [ForgottenController] })).rejects.toThrow(
      "No access rule on: ForgottenController.list",
    );
  });
});

describe("the login limit", () => {
  const from = (ip: string) => get("limited", { "x-forwarded-for": ip });

  it("counts each address on its own", async () => {
    const statuses: number[] = [];
    for (let call = 0; call < 4; call++) statuses.push((await from("203.0.113.1")).status);
    expect(statuses).toEqual([200, 200, 200, 429]);

    const refused = await from("203.0.113.1");
    expect(refused.headers.get("retry-after")).toBe("60");
    expect(await readError(refused)).toEqual({ status: 429, code: "RATE_LIMITED" });
    expect((await from("203.0.113.2")).status).toBe(200);
  });

  it("cannot be avoided by inventing an address", async () => {
    // The proxy in front adds the real address at the end.
    const response = await get("ip", { "x-forwarded-for": "198.51.100.9, 203.0.113.7" });
    expect(await response.json()).toEqual({ ip: "203.0.113.7" });
  });

  it("does not stop anyone while Valkey is down", async () => {
    const down = await startApp(
      { ...services, VALKEY_URL: "redis://127.0.0.1:1", LOGIN_RATE_LIMIT_PER_MINUTE: "1" },
      { controllers: [SampleController] },
    );
    try {
      for (let call = 0; call < 3; call++) {
        expect((await fetch(`${down.url}/api/v1/sample/limited`)).status).toBe(200);
      }
    } finally {
      await down.app.close();
    }
  });
});
