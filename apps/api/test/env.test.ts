import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const valid = {
  DATABASE_URL: "postgresql://user:pw@localhost:5432/db",
  VALKEY_URL: "redis://localhost:6379",
  WEB_ORIGIN: "http://localhost:3000",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  STORAGE_ENDPOINT: "http://127.0.0.1:1",
  STORAGE_BUCKET: "images",
  STORAGE_ACCESS_KEY: "key",
  STORAGE_SECRET_KEY: "secret-storage",
  STORAGE_PUBLIC_URL: "http://127.0.0.1:1/images",
};

describe("parseEnv", () => {
  it("fills in defaults and turns the port into a number", () => {
    expect(parseEnv(valid)).toMatchObject({ NODE_ENV: "development", API_PORT: 4000 });
    expect(parseEnv({ ...valid, API_PORT: "5000" }).API_PORT).toBe(5000);
  });

  it("names every wrong setting without showing its value", () => {
    const read = () => parseEnv({ DATABASE_URL: "mysql://user:secret-pw@host/db", API_PORT: "abc" });
    expect(read).toThrow(/API_PORT[^]*DATABASE_URL[^]*VALKEY_URL/);
    expect(read).not.toThrow(/secret-pw/);
  });

  it.each(["GOOGLE_ISSUER", "YOUTUBE_API_URL", "STORAGE_ENDPOINT", "STORAGE_PUBLIC_URL"] as const)(
    "refuses a %s without HTTPS in production",
    (name) => {
      const secure = {
        ...valid,
        STORAGE_ENDPOINT: "https://storage.test",
        STORAGE_PUBLIC_URL: "https://images.test",
      };
      expect(() => parseEnv({ ...secure, NODE_ENV: "production" })).not.toThrow();
      const local = { ...secure, [name]: "http://127.0.0.1:9000" };
      expect(parseEnv(local)[name]).toBe("http://127.0.0.1:9000");
      expect(() => parseEnv({ ...local, NODE_ENV: "production" })).toThrow(name);
    },
  );

  it.each([
    "STORAGE_ENDPOINT",
    "STORAGE_BUCKET",
    "STORAGE_ACCESS_KEY",
    "STORAGE_SECRET_KEY",
    "STORAGE_PUBLIC_URL",
  ] as const)("does not start without %s", (name) => {
    expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name);
  });

  it.each(["https://example.com/", "https://example.com/login", "example.com"])(
    "refuses %s as the web origin, because browsers never send it like that",
    (origin) => {
      expect(() => parseEnv({ ...valid, WEB_ORIGIN: origin })).toThrow(/WEB_ORIGIN/);
    },
  );
});
