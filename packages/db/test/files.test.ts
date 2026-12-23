import { connectForRules, createTestDatabase } from "@academic-classes/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { baseMigrations, runMigrations } from "../src/index.ts";

let rules: Awaited<ReturnType<typeof connectForRules>>;

beforeAll(async () => {
  const urls = await createTestDatabase();
  await runMigrations(urls.ownerUrl, [baseMigrations]);
  rules = await connectForRules(urls.appUrl);
});
afterAll(() => rules?.close());

describe("platform.localized_text", () => {
  const outcome = (json: string) => rules.outcome(`select '${json}'::platform.localized_text`);

  it.each(['{"bn":"ক"}', '{"bn":"ক","en":"a"}'])("accepts %s", async (json) => {
    expect(await outcome(json)).toBe("ok");
  });

  it.each([
    '{"en":"a"}',
    '{"bn":" "}',
    '{"bn":"ক","en":""}',
    '{"bn":"ক","x":"b"}',
    '{"bn":1}',
    '["bn"]',
    '"bn"',
  ])("refuses %s", async (json) => {
    expect(await outcome(json)).toBe("localized_text_check");
  });
});

describe("platform.files", () => {
  const pending = `insert into platform.files (id, purpose, object_key, uploaded_by)
    values (@file, 'courseImage', 'a', @admin)`;
  const measured = `ready_at = now(), content_type = 'image/webp', byte_size = 10, width = 16, height = 9`;
  const set = (values: string) => `update platform.files set ${values} where id = @file`;
  const ready = set(`status = 'ready', ${measured}`);
  const used = set("status = 'used'");
  const deleting = set("status = 'deleting', deleting_at = now()");
  const remove = "delete from platform.files where id = @file";

  it.each([
    ["is checked, used, given up and removed", "ok", [pending, ready, used, deleting, remove]],
    ["can be given up before it was checked", "ok", [pending, deleting, remove]],
    ["is not ready before it was measured", "files_checked_check", [pending, set("status = 'ready'")]],
    ["is not used before it was measured", "files_checked_check", [pending, used]],
    ["never comes back once it is being removed", "files_change_check", [pending, deleting, set("status = 'pending', deleting_at = null")]],
    ["keeps its purpose", "files_change_check", [pending, set("purpose = 'banner'")]],
    ["has a known purpose", "files_purpose_check", [pending.replace("courseImage", "pdf")]],
    ["has a known status", "files_status_check", [pending, set("status = 'lost'")]],
    ["is removed from storage before its row goes", "files_delete_check", [pending, remove]],
    ["is not deleted while it is used", "files_delete_check", [pending, ready, used, remove]],
    ["has the time it was given up", "files_deleting_check", [pending, set("status = 'deleting'")]],
    ["has no such time otherwise", "files_deleting_check", [pending, set("deleting_at = now()")]],
    ["is not a PDF", "files_content_type_check", [pending, set("content_type = 'application/pdf'")]],
    ["is not an SVG", "files_content_type_check", [pending, set("content_type = 'image/svg+xml'")]],
    ["is not empty", "files_byte_size_check", [pending, set("byte_size = 0")]],
    ["has a width", "files_width_check", [pending, set("width = 0")]],
    ["has a height", "files_height_check", [pending, set("height = 0")]],
    ["has its own place in storage", "files_object_key_key", [pending, pending.replace("@file", "@other")]],
  ])("%s", async (_, expected, statements) => {
    expect(await rules.outcome(...statements)).toBe(expected);
  });
});
