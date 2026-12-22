import type { devices } from "./schema.js";

export type BrowserInfo = Pick<typeof devices.$inferInsert, "kind" | "os" | "browser">;

// The first match wins. Most browsers also claim to be Chrome or Safari, so those come last.
const browsers: [RegExp, string][] = [
  [/FBAN|FBAV|FB_IAB/, "Facebook"],
  [/Instagram/, "Instagram"],
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/UCBrowser\//, "UC Browser"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const systems: [RegExp, string][] = [
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux/, "Linux"],
];

const find = (list: [RegExp, string][], text: string) =>
  list.find(([pattern]) => pattern.test(text))?.[1] ?? "Unknown";

/** Only for showing a device to its owner. A browser can claim anything, so never decide by it. */
export function readBrowserInfo(userAgent = ""): BrowserInfo {
  const os = find(systems, userAgent);
  return {
    kind: os === "Android" || os === "iOS" ? "phone" : "laptop",
    os,
    browser: find(browsers, userAgent),
  };
}
