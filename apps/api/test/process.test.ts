import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { createTestDatabase, testValkeyUrl } from "@academic-classes/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

// Runs the built API as its own process. "pnpm test" builds it first.
const main = fileURLToPath(new URL("../dist/main.js", import.meta.url));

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
  });
  const url = `http://127.0.0.1:${port}`;
  await vi.waitFor(async () => expect((await fetch(`${url}/health/ready`)).status).toBe(200), {
    timeout: 15_000,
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
  });

  it("logs each request with its id but never login tokens", async () => {
    const api = await startReady();
    const response = await fetch(`${api.url}/unknown`, {
      headers: { authorization: "Bearer secret-token", cookie: "session=secret-cookie" },
    });
    const id = response.headers.get("x-request-id");
    expect(id).toBeTruthy();
    await vi.waitFor(() => expect(api.output()).toContain(id));
    expect(api.output()).not.toMatch(/secret-token|secret-cookie/);
  });

  // Windows has no SIGTERM: kill() ends the process at once.
  it.skipIf(process.platform === "win32")("closes its connections on SIGTERM", async () => {
    const api = await startReady();
    api.child.kill("SIGTERM");
    // Node reports the signal, not a code, once Nest has closed everything and passed it on.
    await once(api.child, "exit");
    expect(api.child.exitCode ?? api.child.signalCode).toSatisfy(
      (result) => result === 0 || result === "SIGTERM",
    );
  });
});
