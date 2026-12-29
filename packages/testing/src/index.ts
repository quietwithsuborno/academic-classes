import { createHash, randomUUID } from "node:crypto";
import pg from "pg";
import { inject } from "vitest";
import type {} from "./global-setup.ts";

export type TestDatabase = {
  /** Owns the tables and runs migrations. */
  ownerUrl: string;
  /** The role the running app uses. Row-Level Security applies to it. */
  appUrl: string;
  /** Can do anything. Only for arranging or inspecting a test. */
  superuserUrl: string;
};

/** Creates an empty database, so test files cannot affect each other. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const { host, port } = inject("postgres");
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const url = (login: string, database: string) =>
    `postgresql://${login}@${host}:${port}/${database}`;

  const client = new pg.Client({ connectionString: url("postgres:test", "postgres") });
  await client.connect();
  try {
    await client.query(`create database ${name} owner ac_owner`);
  } finally {
    await client.end();
  }

  return {
    ownerUrl: url("ac_owner:local_owner", name),
    appUrl: url("ac_app:local_app", name),
    superuserUrl: url("postgres:test", name),
  };
}

export function testValkeyUrl(): string {
  return inject("valkeyUrl");
}

/** The settings of the storage, with a bucket of its own for each test file. */
export function testStorage() {
  const endpoint = inject("storageUrl");
  const bucket = `test-${randomUUID()}`;
  return {
    STORAGE_ENDPOINT: endpoint,
    STORAGE_REGION: "us-east-1",
    STORAGE_BUCKET: bucket,
    STORAGE_ACCESS_KEY: "local",
    STORAGE_SECRET_KEY: "local_storage",
    STORAGE_PUBLIC_URL: `${endpoint}/${bucket}`,
  };
}

/** The same name always gives the same id. */
export function idOf(name: string): string {
  const hex = createHash("sha256").update(name).digest("hex");
  return hex.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** The rule that refused a statement, or the SQLSTATE code when the rule has no name. */
function ruleOf(error: unknown): string {
  if (!(error instanceof pg.DatabaseError)) throw error;
  return error.constraint ?? error.code ?? error.message;
}

/** "ok", or the name of the rule that refused the work. */
export async function outcomeOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;
    return "ok";
  } catch (error) {
    return ruleOf(error);
  }
}

/** One connection, for tests of which the transactions really commit. Close it with `end()`. */
export async function connectTo(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}
export type TestConnection = Awaited<ReturnType<typeof connectTo>>;

/**
 * For testing the rules of a table. In the SQL, @name stands for idOf("name").
 * Nothing is kept: every try runs in a transaction that is rolled back.
 */
export async function connectForRules(url: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const run = (statement: string) =>
    client.query(statement.replace(/@(\w+)/g, (_, name: string) => `'${idOf(name)}'`));

  return {
    /**
     * "ok", or the name of the rule that refused the last statement (the SQLSTATE code when the
     * rule has no name). The statements before it must work.
     */
    async outcome(...statements: string[]): Promise<string> {
      const last = statements.at(-1) ?? "";
      await client.query("begin");
      try {
        for (const statement of statements.slice(0, -1)) await run(statement);
        await client.query("set constraints all immediate; set constraints all deferred");
        try {
          await run(last);
          // Also try the rules that normally wait until commit.
          await client.query("set constraints all immediate");
          return "ok";
        } catch (error) {
          return ruleOf(error);
        }
      } finally {
        await client.query("rollback");
      }
    },
    /** The rows of a query that runs after the other statements. */
    async rows(...statements: string[]): Promise<Record<string, unknown>[]> {
      await client.query("begin");
      try {
        for (const statement of statements.slice(0, -1)) await run(statement);
        return (await run(statements.at(-1) ?? "")).rows;
      } finally {
        await client.query("rollback");
      }
    },
    close: () => client.end(),
  };
}
