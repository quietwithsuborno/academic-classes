import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { fakeClient, type FakeGoogle, startFakeGoogle } from "@academic-classes/testing/fake-google";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleLogin } from "../src/modules/identity/google/google-login.js";
import { startApp, WEB_ORIGIN } from "./start-app.js";

const logger = { log: vi.fn(), warn: vi.fn(), error: vi.fn() };
let google: FakeGoogle;
let running: Awaited<ReturnType<typeof startApp>>;
let settings: Record<string, string>;

beforeAll(async () => {
  google = await startFakeGoogle();
  settings = {
    DATABASE_URL: (await createTestDatabase()).appUrl,
    VALKEY_URL: testValkeyUrl(),
    GOOGLE_ISSUER: google.issuer,
    GOOGLE_CLIENT_ID: fakeClient.id,
    GOOGLE_CLIENT_SECRET: fakeClient.secret,
    LOGIN_RATE_LIMIT_PER_MINUTE: "1000",
  };
  running = await startApp(settings, { logger });
});
afterAll(async () => {
  await running?.app.close();
  await google?.close();
});
beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  google.forge = undefined;
  google.down = false;
});

const visit = (path: string, cookie?: string) =>
  fetch(`${running.url}/api/v1/auth/google/${path}`, {
    redirect: "manual",
    headers: cookie ? { cookie } : {},
  });

async function start(returnTo = "/courses/hsc?tab=live", cookie?: string) {
  const response = await visit(`start?returnTo=${encodeURIComponent(returnTo)}`, cookie);
  return {
    response,
    googleUrl: response.headers.get("location") ?? "",
    cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "",
  };
}

/** Sends Google's answer to the login itself, to see the identity it found. */
const finish = (answerUrl: string, cookie: string) =>
  running.app.get(GoogleLogin).finish(new URL(answerUrl).searchParams, cookie.split("=")[1]);

const callback = (answerUrl: string, cookie?: string) =>
  visit(`callback${new URL(answerUrl).search}`, cookie);

describe("starting a login", () => {
  it("sends the person to Google with everything needed to check the answer", async () => {
    const { response, googleUrl } = await start();
    expect(response.status).toBe(303);
    const url = new URL(googleUrl);
    expect(url.origin).toBe(google.issuer);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: fakeClient.id,
      response_type: "code",
      redirect_uri: `${WEB_ORIGIN}/api/v1/auth/google/callback`,
      scope: "openid email profile",
      prompt: "select_account",
      code_challenge_method: "S256",
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      state: expect.stringMatching(/^[\w-]{43}$/),
      nonce: expect.stringMatching(/^[\w-]{43}$/),
    });
  });

  it("gives the browser a cookie that scripts and other sites cannot use", async () => {
    const cookie = (await start()).response.headers.get("set-cookie");
    expect(cookie).toMatch(/^__Host-login=[\w-]{43}; Max-Age=600; Path=\/;/);
    expect(cookie).toMatch(/HttpOnly; Secure; SameSite=Lax$/);
  });

  it("goes back to the page while Google is down, and works again afterwards", async () => {
    const fresh = await startApp(settings, { logger });
    try {
      const url = `${fresh.url}/api/v1/auth/google/start?returnTo=/courses`;
      google.down = true;
      const failed = await fetch(url, { redirect: "manual" });
      expect(failed.headers.get("location")).toBe(`${WEB_ORIGIN}/courses?login=failed`);
      google.down = false;
      const worked = await fetch(url, { redirect: "manual" });
      expect(worked.headers.get("location")).toContain(google.issuer);
    } finally {
      await fresh.app.close();
    }
  });
});

describe("coming back from Google", () => {
  it("gives the checked identity and the page the person was on", async () => {
    const { googleUrl, cookie } = await start();
    expect(await finish(google.approve(googleUrl), cookie)).toEqual({
      result: "verified",
      identity: {
        subject: "google-1",
        email: "student@gmail.com",
        emailVerified: true,
        name: "শিক্ষার্থী",
        pictureUrl: "https://lh3.googleusercontent.com/a/photo",
        hostedDomain: null,
      },
      returnTo: new URL("/courses/hsc?tab=live", WEB_ORIGIN),
    });
  });

  it("works in two tabs at the same time", async () => {
    const first = await start("/one");
    const second = await start("/two", first.cookie);
    expect(second.cookie).toBe(first.cookie);
    expect(await finish(google.approve(first.googleUrl), first.cookie)).toMatchObject({
      result: "verified",
      returnTo: new URL("/one", WEB_ORIGIN),
    });
    expect(await finish(google.approve(second.googleUrl), first.cookie)).toMatchObject({
      result: "verified",
      returnTo: new URL("/two", WEB_ORIGIN),
    });
  });

  it("says so when the person cancelled", async () => {
    const { googleUrl, cookie } = await start();
    const response = await callback(google.cancel(googleUrl), cookie);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${WEB_ORIGIN}/courses/hsc?tab=live&login=cancelled`,
    );
  });

  it("fails without a cookie, and in another browser", async () => {
    const other = await start();
    for (const cookie of [undefined, other.cookie, "__Host-login=short"]) {
      const { googleUrl } = await start();
      const response = await callback(google.approve(googleUrl), cookie);
      expect(response.headers.get("location")).toBe(`${WEB_ORIGIN}/?login=failed`);
    }
  });

  it("accepts an answer once", async () => {
    const { googleUrl, cookie } = await start();
    const answer = google.approve(googleUrl);
    expect(await finish(answer, cookie)).toMatchObject({ result: "verified" });
    expect(await finish(answer, cookie)).toMatchObject({ result: "failed" });
  });

  it("accepts an answer once even when it arrives twice at the same moment", async () => {
    const { googleUrl, cookie } = await start();
    const answer = google.approve(googleUrl);
    const results = await Promise.all([finish(answer, cookie), finish(answer, cookie)]);
    expect(results.map(({ result }) => result).sort()).toEqual(["failed", "verified"]);
  });

  it("does not accept a code from another login", async () => {
    const mine = await start();
    const theirs = await start();
    const answer = new URL(google.approve(mine.googleUrl));
    answer.searchParams.set(
      "code",
      new URL(google.approve(theirs.googleUrl)).searchParams.get("code") ?? "",
    );
    expect(await finish(answer.href, mine.cookie)).toMatchObject({ result: "failed" });
  });
});

describe("a false answer is refused", () => {
  const now = Math.floor(Date.now() / 1000);

  it.each([
    ["signed with another key", { signature: "stranger" }, /signature/],
    ["changed after signing", { signature: "broken" }, /signature/],
    ["from someone else than Google", { claims: { iss: "https://evil.test" } }, /"iss"/],
    ["made for another website", { claims: { aud: "other-client" } }, /"aud"/],
    ["too old", { claims: { iat: now - 7200, exp: now - 3600 } }, /"exp"/],
    ["made for another login", { claims: { nonce: "other" } }, /"nonce"/],
    ["without a nonce", { claims: { nonce: undefined } }, /"nonce"/],
    ["without an email", { claims: { email: undefined } }, /email/],
  ] as const)("%s", async (_name, forge, reason) => {
    const { googleUrl, cookie } = await start();
    google.forge = forge;
    expect(await finish(google.approve(googleUrl), cookie)).toMatchObject({ result: "failed" });
    // It failed for the reason this case is about, and the log holds nothing personal.
    expect(logger.warn).toHaveBeenCalledOnce();
    const logged = JSON.stringify(logger.warn.mock.calls[0]).replaceAll("\\", "");
    expect(logged).toMatch(reason);
    expect(logged).not.toMatch(/student@gmail\.com|google-1|eyJ/);
  });
});
