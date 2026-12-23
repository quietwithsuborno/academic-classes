import { randomUUID } from "node:crypto";
import { workspaceIdSchema } from "@academic-classes/contracts/question-bank";
import { baseMigrations, createDatabase, runMigrations } from "@academic-classes/db";
import { createTestDatabase } from "@academic-classes/testing";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { questionBankMigrations } from "../src/index.ts";
import { withWorkspace } from "../src/workspace.ts";

type Connection = ReturnType<typeof createDatabase>;

let owner: Connection;
let app: Connection;

beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations, questionBankMigrations]);
  owner = createDatabase({ url: urls.ownerUrl, onIdleError: () => {} });
  // One connection, so a workspace left behind by one request would reach the next one.
  app = createDatabase({ url: urls.appUrl, maxConnections: 1, onIdleError: () => {} });
});

afterAll(async () => {
  await Promise.all([owner?.close(), app?.close()]);
});

/** Tables in the question_bank schema that do not separate workspaces. */
async function unprotectedTables() {
  const { rows } = await owner.db.execute<{ name: string }>(sql`
    select c.relname as name
    from pg_class c
    where c.relnamespace = 'question_bank'::regnamespace
      and c.relkind in ('r', 'p')
      and not (
        c.relrowsecurity
        and exists (
          select from pg_attribute a
          where a.attrelid = c.oid and a.attnotnull
            -- The list of workspaces is separated by its own id.
            and a.attname = case c.relname when 'workspaces' then 'id' else 'workspace_id' end
        )
        and exists (select from pg_policy p where p.polrelid = c.oid)
      )
    order by name`);
  return rows.map((row) => row.name);
}

describe("the question_bank schema", () => {
  it("separates workspaces in every table", async () => {
    expect(await unprotectedTables()).toEqual([]);
  });

  it("would report a table without Row-Level Security", async () => {
    await owner.db.execute(sql`create table question_bank.forgotten (workspace_id uuid not null)`);
    try {
      expect(await unprotectedTables()).toEqual(["forgotten"]);
    } finally {
      await owner.db.execute(sql`drop table question_bank.forgotten`);
    }
  });
});

describe("withWorkspace", () => {
  const first = workspaceIdSchema.parse(randomUUID());
  const second = workspaceIdSchema.parse(randomUUID());

  const add = (workspace: typeof first, body: string) =>
    withWorkspace(app.db, workspace, (tx) =>
      tx.execute(sql`insert into question_bank.sample values (${workspace}, ${body})`),
    );
  const read = (workspace: typeof first) =>
    withWorkspace(app.db, workspace, async (tx) => {
      const { rows } = await tx.execute(sql`select body from question_bank.sample`);
      return rows.map((row) => row.body);
    });

  beforeAll(async () => {
    await owner.db.execute(
      sql`create table question_bank.sample (workspace_id uuid not null, body text not null)`,
    );
    await owner.db.execute(sql`alter table question_bank.sample enable row level security`);
    await owner.db.execute(sql`
      create policy workspace on question_bank.sample
      using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)`);
    await add(first, "এক");
    await add(second, "দুই");
  });

  it("shows a workspace only its own rows", async () => {
    expect(await read(first)).toEqual(["এক"]);
    expect(await read(second)).toEqual(["দুই"]);
  });

  it("refuses to write a row for another workspace", async () => {
    const write = withWorkspace(app.db, first, (tx) =>
      tx.execute(sql`insert into question_bank.sample values (${second}, 'x')`),
    );
    await expect(write).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it("does not change another workspace's rows", async () => {
    await withWorkspace(app.db, first, (tx) =>
      tx.execute(sql`update question_bank.sample set body = 'changed'`),
    );
    expect(await read(second)).toEqual(["দুই"]);
    await withWorkspace(app.db, first, (tx) =>
      tx.execute(sql`update question_bank.sample set body = 'এক'`),
    );
  });

  it("leaves no workspace behind for the next query on the same connection", async () => {
    await read(first);
    const { rows } = await app.db.execute(sql`select * from question_bank.sample`);
    expect(rows).toEqual([]);
  });
});
