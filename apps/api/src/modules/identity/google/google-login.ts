import { Inject, Injectable, Logger } from "@nestjs/common";
import { ENV } from "../../../config/config.module.js";
import type { Env } from "../../../config/env.js";
import { LoginAttempts } from "../login-attempts.js";
import { safeReturnTo } from "../return-to.js";
import { GoogleClient, type GoogleIdentity } from "./google-client.js";

type Finished =
  | { result: "verified"; identity: GoogleIdentity; returnTo: URL }
  | { result: "cancelled" | "failed"; returnTo: URL };

/**
 * Why a login failed, for the log. Only codes and messages: the error objects also hold what
 * Google said about the person.
 */
function reasons(error: unknown): string[] {
  if (!(error instanceof Error)) return [];
  const code = "code" in error ? `${String(error.code)}: ` : "";
  return [`${code}${error.message}`, ...reasons(error.cause)];
}

@Injectable()
export class GoogleLogin {
  private readonly logger = new Logger(GoogleLogin.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly google: GoogleClient,
    private readonly attempts: LoginAttempts,
  ) {}

  /** Returns Google's address, or nothing when a login cannot start now. */
  async start(returnTo: URL, cookie: string): Promise<URL | undefined> {
    try {
      const { url, state, ...secrets } = await this.google.loginUrl();
      await this.attempts.save(state, cookie, { ...secrets, returnTo: returnTo.href });
      return url;
    } catch (error) {
      this.logger.error({ reasons: reasons(error) }, "Google login could not start");
      return undefined;
    }
  }

  async finish(answer: URLSearchParams, cookie: string | undefined): Promise<Finished> {
    let returnTo = safeReturnTo(undefined, this.env.WEB_ORIGIN);
    try {
      const state = answer.get("state");
      const attempt = state && cookie ? await this.attempts.take(state, cookie) : undefined;
      // Too late, used already, or started in another browser.
      if (!state || !attempt) return { result: "failed", returnTo };

      returnTo = new URL(attempt.returnTo);
      if (answer.get("error") === "access_denied") return { result: "cancelled", returnTo };
      const identity = await this.google.identify(answer, { ...attempt, state });
      return { result: "verified", identity, returnTo };
    } catch (error) {
      this.logger.warn({ reasons: reasons(error) }, "Google login failed");
      return { result: "failed", returnTo };
    }
  }
}
