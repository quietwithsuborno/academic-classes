import { describe, expect, it } from "vitest";
import { isEmail, isReason, normalizeEmail, readContact, resultOf, whatsappMessageUrl } from "@/lib/member-form";

describe("the form for new staff", () => {
  it("knows a Gmail address from half of one", () => {
    expect(normalizeEmail(" Some.One@Gmail.com ")).toBe("some.one@gmail.com");
    for (const text of ["", "someone", "someone@", "someone@gmail", "some one@gmail.com"]) expect(isEmail(text)).toBe(false);
    expect(isEmail("some.one+x@gmail.com")).toBe(true);
  });

  it("needs a phone number, not an address", () => {
    expect(readContact("+88 ০১৭১২-৩৪৫৬৭৮", "  ")).toEqual({ problem: null, contact: { phone: "01712345678", address: null } });
    expect(readContact("0171234567", "ঢাকা")).toEqual({ problem: "phone" });
    expect(readContact("01712345678", "ক".repeat(301))).toEqual({ problem: "address" });
  });

  it("asks for a real reason", () => {
    expect([" ab ", "abc", "ক".repeat(500), "ক".repeat(501)].map(isReason)).toEqual([false, true, true, false]);
  });

  it("opens the chat of that number with the whole text", () => {
    const text = "নমস্কার & welcome? #1";
    const url = new URL(whatsappMessageUrl("01712345678", text));
    expect([url.origin, url.pathname, url.searchParams.get("text")]).toEqual(["https://wa.me", "/8801712345678", text]);
    expect(new URL(whatsappMessageUrl(null, text)).pathname).toBe("/");
  });

  it("tells no internet from an ended login", () => {
    expect(resultOf({ ok: false, reached: false, code: null, error: null })).toBe("offline");
    expect(resultOf({ ok: false, reached: true, code: "SESSION_REVOKED", error: null })).toBe("loggedOut");
    expect(resultOf({ ok: false, reached: true, code: "VALIDATION", error: null })).toBe("failed");
    expect(resultOf({ ok: false, reached: true, code: "NOT_FOUND", error: null })).toBe("conflict");
  });
});
