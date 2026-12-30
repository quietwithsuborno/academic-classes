import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

// Runs the built API as its own process. "pnpm test" builds it first.
const main = fileURLToPath(new URL("../dist/main.js", import.meta.url));

/** Loading all the code takes half a minute on a computer that is short of memory. */
const START_TIMEOUT = 60_000;

let child: ChildProcess | undefined;

afterEach(async () => {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill("SIGKILL");
    await once(child, "exit");
  }
});

function start(env: Record<string, string>) {
  const started = spawn(process.execPath, [main], { env });
  child = started;
  let output = "";
  started.stdout.on("data", (chunk) => (output += chunk));
  started.stderr.on("data", (chunk) => (output += chunk));
  return { child: started, output: () => output };
}

async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  server.close();
  await once(server, "close");
  if (!address || typeof address === "string") throw new Error("No free port");
  return address.port;
}

async function startReady() {
  const port = await freePort();
  const { appUrl } = await createTestDatabase();
  const api = start({
    NODE_ENV: "production",
    API_PORT: String(port),
    DATABASE_URL: appUrl,
    VALKEY_URL: testValkeyUrl(),
    WEB_ORIGIN: "http://localhost:3000",
    GOOGLE_ISSUER: "https://127.0.0.1:1",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret-client",
    STORAGE_ENDPOINT: "https://127.0.0.1:1",
    STORAGE_BUCKET: "images",
    STORAGE_ACCESS_KEY: "key",
    STORAGE_SECRET_KEY: "secret-storage",
    STORAGE_PUBLIC_URL: "https://127.0.0.1:1/images",
  });
  const url = `http://127.0.0.1:${port}`;
  await vi.waitFor(async () => expect((await fetch(`${url}/health/ready`)).status).toBe(200), {
    timeout: START_TIMEOUT,
    interval: 100,
  });
  return { ...api, url };
}

describe("the API process", () => {
  it("does not start with wrong settings", async () => {
    const api = start({ DATABASE_URL: "mysql://user:secret-pw@host/db" });
    const [code] = await once(api.child, "close");
    expect(code).toBe(1);
    expect(api.output()).toContain("DATABASE_URL");
    expect(api.output()).not.toContain("secret-pw");
  }, START_TIMEOUT);

  it("logs each request with its id but never login tokens", async () => {
    const api = await startReady();
    // Google cannot be reached here, so the answer leads back to the page the person was on.
    const response = await fetch(`${api.url}/api/v1/auth/google/start?returnTo=/search%3Fq=secret-word`, {
      redirect: "manual",
      headers: { authorization: "Bearer secret-token", cookie: "session=secret-cookie", referer: "http://localhost:3000/secret-page" },
    });
    const id = response.headers.get("x-request-id");
    expect(id).toBeTruthy();
    expect(response.headers.get("location")).toContain("secret-word");
    await vi.waitFor(() => expect(api.output()).toContain(id));
    expect(api.output()).not.toMatch(/secret-/);
  }, START_TIMEOUT + 15_000);

  // Windows has no SIGTERM: kill() ends the process at once.
  it.skipIf(process.platform === "win32")("closes its connections on SIGTERM", async () => {
    const api = await startReady();
    api.child.kill("SIGTERM");
    const [code] = await once(api.child, "close");
    expect(code).toBe(0);
    expect(api.output()).toContain("Connections closed");
  }, START_TIMEOUT + 15_000);
});
