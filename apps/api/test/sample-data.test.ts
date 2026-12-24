import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createDatabase } from "@academic-classes/db";
import { createTestDatabase, type TestDatabase, testStorage } from "@academic-classes/testing";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the built commands the way a developer does. "pnpm test" builds them first.
let urls: TestDatabase;
let storage: Record<string, string>;
let admin: ReturnType<typeof createDatabase>;

function run(command: string, env: Record<string, string>) {
  const file = fileURLToPath(new URL(`../dist/cli/${command}.js`, import.meta.url));
  return new Promise<{ ok: boolean; output: string }>((resolve) => {
    execFile(process.execPath, [file], { env }, (error, stdout, stderr) =>
      resolve({ ok: !error, output: stdout + stderr }),
    );
  });
}

const count = async (from: string) => {
  const { rows } = await admin.db.execute<{ n: number }>(
    sql.raw(`select count(*)::int as n from ${from}`),
  );
  return rows[0]?.n;
};

beforeAll(async () => {
  urls = await createTestDatabase();
  admin = createDatabase({ url: urls.superuserUrl, onIdleError: () => {} });
  const migrated = await run("migrate", { DATABASE_MIGRATION_URL: urls.ownerUrl });
  expect(migrated).toEqual({ ok: true, output: "Migrations are up to date.\n" });
  storage = { ...testStorage(), WEB_ORIGIN: "http://localhost:3000" };
  // Running it again changes nothing.
  for (let time = 0; time < 2; time++)
    expect(await run("setup-storage", storage)).toEqual({
      ok: true,
      output: "The storage is ready.\n",
    });
});
afterAll(() => admin?.close());

describe("the sample-data command", () => {
  it("refuses any database that is not on this computer, and production", async () => {
    const remote = "postgres://app:secret-pw@db.example.com/live";
    const refused: Record<string, string>[] = [
      { DATABASE_URL: remote },
      { DATABASE_URL: urls.appUrl, NODE_ENV: "production" },
    ];
    for (const env of refused) {
      const { ok, output } = await run("sample-data", env);
      expect(ok).toBe(false);
      expect(output).toBe("Sample data is only for a database on your own computer.\n");
    }
    expect(await count("catalog.courses")).toBe(0);
  });

  it("refuses a storage that is not on this computer", async () => {
    const remote = { ...storage, STORAGE_ENDPOINT: "https://storage.example.com" };
    const { ok, output } = await run("sample-data", { ...remote, DATABASE_URL: urls.appUrl });
    expect(ok).toBe(false);
    expect(output).toBe("Sample data is only for a storage on your own computer.\n");
  });

  it("adds everything once", async () => {
    const env = { ...storage, DATABASE_URL: urls.appUrl };
    expect(await run("sample-data", env)).toEqual({
      ok: true,
      output: "Added 23 sample courses and 12 mentors.\n",
    });
    expect(await count("catalog.courses where status = 'published'")).toBe(23);
    expect(await count("platform.audit_log where action = 'sampleData.added'")).toBe(1);

    const again = await run("sample-data", env);
    expect(again.ok).toBe(false);
    expect(again.output).toBe("This database already has these classes. Nothing was added.\n");
    expect(await count("catalog.courses")).toBe(23);
    expect(await count("platform.files")).toBe(23 + 12 + 6);
    // It starts the command twice, and each time that draws 41 images.
  }, 60_000);

  it("puts every image where a browser can read it", async () => {
    const { rows } = await admin.db.execute<{ object_key: string }>(
      sql`select object_key from platform.files`,
    );
    const answers = await Promise.all(
      rows.map(({ object_key }) => fetch(`${storage.STORAGE_PUBLIC_URL}/${object_key}`)),
    );
    expect(new Set(answers.map(({ status }) => status))).toEqual(new Set([200]));
    expect(answers[0]?.headers.get("content-type")).toBe("image/webp");
  });

  it("points only at things that exist in the other modules", async () => {
    // No foreign key does this between modules, so the sample data could get it wrong.
    expect(
      await count(`learning.course_outlines o full join catalog.courses c on c.id = o.course_id
        left join catalog.grades g on g.id = c.grade_id
        where o.qb_class_id is distinct from g.qb_class_id`),
    ).toBe(0);
    expect(
      await count(`catalog.course_mentors c left join site_content.mentors m
        on m.id = c.mentor_id where m.id is null`),
    ).toBe(0);
    expect(
      await count(`site_content.banners b left join catalog.courses c on c.id = b.course_id
        where b.course_id is not null and c.id is null`),
    ).toBe(0);
  });

  it("leaves some lectures of the dated course open and some closed", async () => {
    const dated = `learning.lectures l join learning.chapters c on c.id = l.chapter_id
      join learning.course_subjects s on s.id = c.course_subject_id
      join catalog.courses k on k.id = s.course_id where k.slug = 'ssc-general-math'`;
    expect(await count(`${dated} and l.opens_at <= now()`)).toBeGreaterThan(0);
    expect(await count(`${dated} and l.opens_at > now()`)).toBeGreaterThan(0);
    expect(await count(`${dated} and l.opens_at is null`)).toBe(0);
  });
});
