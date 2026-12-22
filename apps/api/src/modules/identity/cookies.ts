import { randomBytes } from "node:crypto";
import { parseCookie } from "cookie";
import type { Request, Response } from "express";

type CookieName = "login";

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

export function writeCookie(
  response: Response,
  name: CookieName,
  value: string,
  { webOrigin, seconds }: { webOrigin: string; seconds: number },
) {
  const secure = isSecure(webOrigin);
  response.cookie(fullName(name, secure), value, {
    httpOnly: true,
    secure,
    // Lax and not Strict: the cookie must come along when Google sends the person back.
    sameSite: "lax",
    path: "/",
    maxAge: seconds * 1000,
  });
}
