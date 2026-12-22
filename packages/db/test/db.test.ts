import { createTestDatabase, type TestDatabase } from "@academic-classes/testing";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { baseMigrations, createDatabase, runMigrations } from "../src/index.ts";

let urls: TestDatabase;
const open: { close: () => Promise<void> }[] = [];

function connect(url: string, onIdleError: (error: Error) => void = () => {}) {
  const database = createDatabase({ url, maxConnections: 1, onIdleError });
  open.push(database);
  return database.db;
}

beforeAll(async () => {
  urls = await createTestDatabase();
});

afterAll(async () => {
  await Promise.all(open.map((database) => database.close()));
});

describe("runMigrations", () => {
  it("applies each migration once when several deploys run at the same moment", async () => {
    const run = () => runMigrations(urls.ownerUrl, [baseMigrations]);
    await Promise.all([run(), run(), run()]);

    const { rows } = await connect(urls.ownerUrl).execute(
      sql`select count(*)::int as count, count(distinct hash)::int as different from migrations.base`,
    );
    expect(rows[0]?.count).toBeGreaterThan(0);
    expect(rows[0]?.count).toBe(rows[0]?.different);
  });
});

describe("the app role", () => {
  it("can use rows in tables the owner creates, but cannot change the tables", async () => {
    await runMigrations(urls.ownerUrl, [baseMigrations]);
    const owner = connect(urls.ownerUrl);
    await owner.execute(sql`create schema sample`);
    await owner.execute(sql`grant usage on schema sample to ac_app`);
    await owner.execute(sql`create table sample.items (id serial primary key, name text)`);

    const app = connect(urls.appUrl);
    await app.execute(sql`insert into sample.items (name) values ('এক')`);
    const { rows } = await app.execute(sql`select name from sample.items`);
    expect(rows).toEqual([{ name: "এক" }]);

    const denied = { cause: { code: "42501" } };
    await expect(app.execute(sql`create table sample.other (id int)`)).rejects.toMatchObject(denied);
    await expect(app.execute(sql`drop table sample.items`)).rejects.toMatchObject(denied);
    await expect(app.execute(sql`select * from migrations.base`)).rejects.toMatchObject(denied);
  });
});

describe("createDatabase", () => {
  it("reports a broken idle connection and then reconnects", async () => {
    const onIdleError = vi.fn();
    const app = connect(urls.appUrl, onIdleError);
    const { rows } = await app.execute(sql`select pg_backend_pid() as pid`);

    // The same thing a database restart does to the connection.
    await connect(urls.superuserUrl).execute(sql`select pg_terminate_backend(${rows[0]?.pid})`);
    await vi.waitFor(() => expect(onIdleError).toHaveBeenCalledOnce());

    await expect(app.execute(sql`select 1`)).resolves.toBeDefined();
  });
});
