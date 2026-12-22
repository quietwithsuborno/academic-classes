import { type SessionResponse, sessionResponseSchema } from "@academic-classes/contracts/identity";
import type { FakeGoogle } from "@academic-classes/testing/fake-google";
import { WEB_ORIGIN } from "./start-app.js";

export const phone =
  "Mozilla/5.0 (Linux; Android 15; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";

/** Keeps cookies and follows a login the way a real browser does. */
export class TestBrowser {
  readonly cookies = new Map<string, string>();

  constructor(
    private readonly apiUrl: string,
    private readonly google: FakeGoogle,
  ) {}

  async fetch(path: string, init: { method?: string; headers?: object; body?: string } = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await fetch(`${this.apiUrl}/api/v1${path}`, {
      redirect: "manual",
      method: init.method,
      body: init.body,
      headers: { cookie, "user-agent": phone, ...init.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const [, name = "", value = ""] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }
    return response;
  }

  /** Goes to Google and chooses an account. Returns the address Google sends the browser to. */
  async approve(account: { sub: string; email?: string; name?: string }): Promise<string> {
    const response = await this.fetch("/auth/google/start?returnTo=/courses");
    const { sub, email = `${sub}@gmail.com`, name = sub } = account;
    this.google.account = { sub, email, email_verified: true, name };
    const answer = new URL(this.google.approve(response.headers.get("location") ?? ""));
    return `/auth/google/callback${answer.search}`;
  }

  /** Returns what the web app is told: "ok", "device-limit" and so on. */
  async finish(callback: string): Promise<string | null> {
    const location = new URL((await this.fetch(callback)).headers.get("location") ?? "");
    return location.searchParams.get("login");
  }

  async login(sub: string): Promise<string | null> {
    return this.finish(await this.approve({ sub }));
  }

  logout() {
    return this.fetch("/auth/logout", { method: "POST", headers: { origin: WEB_ORIGIN } });
  }

  async session(): Promise<SessionResponse> {
    return sessionResponseSchema.parse(await (await this.fetch("/auth/session")).json());
  }
}
