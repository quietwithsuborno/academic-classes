import { createDatabase } from "@academic-classes/db";
import { createTestDatabase } from "@academic-classes/testing";
import { sql } from "drizzle-orm";
import { pinoHttp } from "pino-http";
import { expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";
import { loggingOptions } from "../src/config/logging.js";
import { unusedServices } from "./start-app.js";

it("logs a failed query without the values it was sent with", async () => {
  const env = parseEnv({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://x@localhost/x",
    VALKEY_URL: "redis://localhost",
    WEB_ORIGIN: "http://localhost:3000",
    ...unusedServices,
  });
  const { appUrl } = await createTestDatabase();
  const { db, close } = createDatabase({ url: appUrl, onIdleError: () => {} });
  const email = "someone@gmail.com";
  const failure: unknown = await db
    .execute(sql`select ${email} from missing_table`)
    .catch((error: unknown) => error);
  await close();

  let output = "";
  const { logger } = pinoHttp(
    loggingOptions(env).pinoHttp as object,
    { write: (line: string) => (output += line) } as never,
  );
  logger.error({ err: failure }, "Request failed");
  logger.error({ err: new Error("an ordinary mistake") }, "Request failed");

  expect(output).toContain('relation \\"missing_table\\" does not exist');
  expect(output).toContain("logging.test.ts");
  expect(output).toContain("an ordinary mistake");
  expect(output).not.toContain(email);
});
