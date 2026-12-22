import { createHash } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { Redis } from "ioredis";
import { z } from "zod";
import { VALKEY } from "../../infrastructure/valkey.module.js";

export const LOGIN_ATTEMPT_SECONDS = 10 * 60;

const attemptSchema = z.object({
  /** Hash of the login cookie, so only the browser that started the login can finish it. */
  browser: z.string(),
  nonce: z.string(),
  codeVerifier: z.string(),
  returnTo: z.string(),
});
export type LoginAttempt = Omit<z.infer<typeof attemptSchema>, "browser">;

const key = (state: string) => `login:${state}`;
const hash = (cookie: string) => createHash("sha256").update(cookie).digest("base64url");

/** What we must remember while a person is at Google. Several tabs can log in at the same time. */
@Injectable()
export class LoginAttempts {
  constructor(@Inject(VALKEY) private readonly valkey: Redis) {}

  async save(state: string, cookie: string, attempt: LoginAttempt) {
    const value = JSON.stringify({ ...attempt, browser: hash(cookie) });
    await this.valkey.set(key(state), value, "EX", LOGIN_ATTEMPT_SECONDS);
  }

  /** Works once: reading an attempt also removes it, so an answer from Google cannot be replayed. */
  async take(state: string, cookie: string): Promise<LoginAttempt | undefined> {
    const value = await this.valkey.getdel(key(state));
    if (!value) return undefined;
    const { browser, ...attempt } = attemptSchema.parse(JSON.parse(value));
    return browser === hash(cookie) ? attempt : undefined;
  }
}
