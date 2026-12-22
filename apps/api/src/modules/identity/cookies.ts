import { randomBytes } from "node:crypto";
import { parseCookie } from "cookie";
import type { Request, Response } from "express";

type CookieName = "login" | "device" | "session";

/**
 * Browsers keep a cookie 400 days at most. When a login really ends is decided on the server,
 * because the web app cannot renew cookies while it draws a page.
 */
export const LONGEST_COOKIE_SECONDS = 400 * 24 * 60 * 60;

/**
 * With HTTPS the name gets the __Host- prefix. Browsers then let only this exact host set or
 * receive the cookie, so no subdomain can read or replace it. Local development has no HTTPS.
 */
const fullName = (name: CookieName, secure: boolean) => (secure ? `__Host-${name}` : name);

const isSecure = (webOrigin: string) => webOrigin.startsWith("https:");

/** 32 random bytes, which nobody can guess. */
export const newToken = () => randomBytes(32).toString("base64url");
const tokenPattern = /^[\w-]{43}$/;

export function readCookie(request: Request, name: CookieName, webOrigin: string) {
  const value = parseCookie(request.headers.cookie ?? "")[fullName(name, isSecure(webOrigin))];
  return value && tokenPattern.test(value) ? value : undefined;
}

const cookieOptions = (secure: boolean) => ({
  httpOnly: true,
  secure,
  // Lax and not Strict: the cookie must come along when Google sends the person back.
  sameSite: "lax" as const,
  path: "/",
});

export function writeCookie(
  response: Response,
  name: CookieName,
  value: string,
  { webOrigin, seconds }: { webOrigin: string; seconds: number },
) {
  const secure = isSecure(webOrigin);
  response.cookie(fullName(name, secure), value, {
    ...cookieOptions(secure),
    maxAge: seconds * 1000,
  });
}

export function clearCookie(response: Response, name: CookieName, webOrigin: string) {
  const secure = isSecure(webOrigin);
  response.clearCookie(fullName(name, secure), cookieOptions(secure));
}
