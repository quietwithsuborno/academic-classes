import { expect, it } from "vitest";
import { readBrowserInfo } from "../src/modules/identity/browser-info.js";
import { phone } from "./test-browser.js";

const webkit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0";

it.each([
  [phone, "phone", "Android", "Chrome"],
  [`Mozilla/5.0 (Linux; Android 15; K) ${chrome} SamsungBrowser/29.0 Mobile Safari/537.36`, "phone", "Android", "Samsung Internet"],
  [`Mozilla/5.0 (Linux; Android 15; K) ${chrome} Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/500.0;]`, "phone", "Android", "Facebook"],
  [`Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) ${webkit} Version/26.1 Mobile/15E148 Safari/604.1`, "phone", "iOS", "Safari"],
  [`Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) ${webkit} CriOS/143.0 Mobile/15E148 Safari/604.1`, "phone", "iOS", "Chrome"],
  [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/143.0.0.0`, "laptop", "Windows", "Edge"],
  ["Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0", "laptop", "Linux", "Firefox"],
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${webkit} Version/26.1 Safari/605.1.15`, "laptop", "macOS", "Safari"],
  [undefined, "laptop", "Unknown", "Unknown"],
])("reads %s", (userAgent, kind, os, browser) => {
  expect(readBrowserInfo(userAgent)).toEqual({ kind, os, browser });
});
