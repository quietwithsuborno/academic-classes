import { describe, expect, it } from "vitest";
import { safeReturnTo } from "../src/modules/identity/return-to.js";

const web = "https://web.test";

describe("safeReturnTo", () => {
  it.each([
    ["/courses/hsc?tab=live#top", `${web}/courses/hsc?tab=live#top`],
    ["/search?q=https://evil.test", `${web}/search?q=https://evil.test`],
    ["/courses?login=failed", `${web}/courses`],
  ])("keeps the page %s", (value, expected) => {
    expect(safeReturnTo(value, web).href).toBe(expected);
  });

  it.each([
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/\t/evil.test",
    "/\n/evil.test",
    "javascript:alert(1)",
    "evil.test",
    "/api/v1/auth/google/start",
    "/x/../api/v1/auth/google/start",
    `/${"a".repeat(2_000)}`,
    ["/a", "/b"],
    undefined,
  ])("never leaves our pages for %j", (value) => {
    expect(safeReturnTo(value, web).href).toBe(`${web}/`);
  });

  it("stays on our site when the path itself looks like an address", () => {
    expect(safeReturnTo("/x/..//evil.test", web).href).toBe(`${web}//evil.test`);
  });
});
