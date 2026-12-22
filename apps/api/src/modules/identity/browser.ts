import type { Request, Response } from "express";
import { type BrowserInfo, readBrowserInfo } from "./browser-info.js";
import { LONGEST_COOKIE_SECONDS, newToken, readCookie, writeCookie } from "./cookies.js";

/** What a login needs to know about the browser it happens in. */
export type Browser = {
  /** The cookie that recognises this browser. */
  deviceToken: string;
  /** The login this browser had until now, perhaps of someone else. */
  oldSessionToken: string | undefined;
  info: BrowserInfo;
};

/** Recognises this browser at its next login. It does not log anyone in. */
export function keepDeviceToken(request: Request, response: Response, webOrigin: string): string {
  const token = readCookie(request, "device", webOrigin) ?? newToken();
  writeCookie(response, "device", token, { webOrigin, seconds: LONGEST_COOKIE_SECONDS });
  return token;
}

export const readBrowser = (request: Request, response: Response, webOrigin: string): Browser => ({
  deviceToken: keepDeviceToken(request, response, webOrigin),
  oldSessionToken: readCookie(request, "session", webOrigin),
  info: readBrowserInfo(request.headers["user-agent"]),
});

export function writeSession(response: Response, sessionToken: string, webOrigin: string) {
  writeCookie(response, "session", sessionToken, { webOrigin, seconds: LONGEST_COOKIE_SECONDS });
}
