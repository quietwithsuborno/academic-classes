import { randomUUID } from "node:crypto";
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
