import { crc32, deflateSync } from "node:zlib";
import { gradeListSchema } from "@academic-classes/contracts/catalog";
import { fileSchema } from "@academic-classes/contracts/files";
import { files } from "@academic-classes/db";
import { testStorage } from "@academic-classes/testing";
import { eq, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Storage } from "../src/infrastructure/storage.js";
import { setupStorage } from "../src/infrastructure/storage-client.js";
import { FileCleaner } from "../src/modules/files/file-cleaner.js";
import { useFile } from "../src/modules/files/index.js";
import {
  assign,
  boss,
  complete,
  details,
  grade,
  manager,
  move,
  newCourse,
  ok,
  press,
  saveListing,
  staff,
  startCourses,
  teacher,
  waitForLock,
} from "./course-app.js";
import { WEB_ORIGIN } from "./start-app.js";
import {
  fileRow,
  finish,
  picture,
  send,
  start,
  startStorageLine,
  statusOf,
  upload,
} from "./upload-app.js";

let line: Awaited<ReturnType<typeof startStorageLine>>;
let storage: Storage;
let small: Buffer;

beforeAll(async () => {
  const settings = testStorage();
  await setupStorage(settings, WEB_ORIGIN);
  line = await startStorageLine(settings.STORAGE_ENDPOINT);
  await startCourses({ ...settings, STORAGE_ENDPOINT: line.url });
  storage = staff.app.get(Storage);
  small = await picture().jpeg().toBuffer();
});
afterAll(() => line?.close());

const get = (url: string) => fetch(url).then(({ status }) => status);

describe("an upload", () => {
  it("becomes a clean WebP that everyone can read", async () => {
    // A phone photo: stored on its side, with the place where it was taken, and a script behind it.
    const photo = await picture(1200, 2000)
      .jpeg()
      .withMetadata({ orientation: 6 })
      .withExif({ IFD0: { Artist: "secret-name" }, IFD3: { GPSLatitude: "23/1 48/1 0/1" } })
      .toBuffer();
    const body = Buffer.concat([photo, Buffer.from("<script>alert(1)</script>")]);
    expect(body.includes("secret-name")).toBe(true);

    const file = await upload(body);
    // Turned upright it is 2000 x 1200, and 16:9 is cut out of the middle of that.
    expect(file).toMatchObject({ width: 1600, height: 900 });
    const response = await fetch(file.url);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toContain("immutable");
    const made = Buffer.from(await response.arrayBuffer());
    expect(await sharp(made).metadata()).toMatchObject({ format: "webp", width: 1600, height: 900 });
    for (const hidden of ["secret-name", "<script>", "Exif", "EXIF"])
      expect(made.includes(hidden)).toBe(false);

    expect(await fileRow(file.id)).toMatchObject({
      status: "ready",
      contentType: "image/webp",
      byteSize: made.length,
    });
    expect(await storage.read(`incoming/${file.id}`, 1e6)).toBe("missing");
    // Pressing twice, or a lost answer.
    expect((await finish(file.id)).data).toEqual(file);
  });

  it.each([
    ["mentorPhoto", { width: 600, height: 900 }, { width: 600, height: 600 }],
    ["gradeIcon", { width: 600, height: 900 }, { width: 256, height: 256 }],
    ["banner", { width: 3000, height: 1000 }, { width: 2400, height: 800 }],
    ["courseImage", { width: 100, height: 100 }, { width: 100, height: 56 }],
    ["banner", { width: 3000, height: 1 }, { width: 2400, height: 1 }],
  ])("for a %s of %o is made %o", async (purpose, from, to) => {
    const body = await picture(from.width, from.height).jpeg().toBuffer();
    expect(await upload(body, purpose, boss)).toMatchObject(to);
  });

  it("takes PNG and WebP too", async () => {
    for (const body of [await picture().png().toBuffer(), await picture().webp().toBuffer()])
      expect(await upload(body)).toMatchObject({ width: 320, height: 180 });
  });

  it("goes by link only with the named type, size and place, and only for a while", async () => {
    const { id, uploadUrl } = await start(small);
    expect(uploadUrl).toContain(`/incoming/${id}?`);
    expect(await send(uploadUrl, small, "text/html")).toBe(403);
    expect(await send(uploadUrl, Buffer.concat([small, small]))).toBe(403);
    expect(await send(uploadUrl.replace("/incoming/", "/public/"), small)).toBe(403);

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - 6 * 60_000 });
    const old = await start(small).finally(() => vi.useRealTimers());
    expect(await send(old.uploadUrl, small)).toBe(403);
    expect(await finish(old.id)).toMatchObject({ code: "FILE_REJECTED", rejected: "missing" });

    // Before the upload there is nothing to take, and afterwards it still works.
    expect(await finish(id)).toMatchObject({ status: 422, rejected: "missing" });
    expect(await send(uploadUrl, small)).toBe(200);
    expect(await get(uploadUrl.split("?")[0] ?? "")).toBe(403);
    expect((await finish(id)).status).toBe(200);
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>1</script></svg>`;
  it.each<[string, string, () => Promise<Buffer> | Buffer]>([
    ["an SVG", "type", () => Buffer.from(svg)],
    ["a web page", "type", () => Buffer.from("<html><script>1</script></html>")],
    ["a PDF", "type", () => Buffer.from("%PDF-1.7\n1 0 obj")],
    ["a GIF", "type", () => picture().gif().toBuffer()],
    ["only the first bytes of a JPG", "broken", () => Buffer.from("\xff\xd8\xff<svg/>", "latin1")],
    ["half a JPG", "broken", async () => cut(await noise().jpeg().toBuffer())],
    ["half a PNG", "broken", async () => cut(await noise().png().toBuffer())],
    ["half a WebP", "broken", async () => cut(await noise().webp().toBuffer())],
    ["80 million pixels in a small file", "tooManyPixels", () => hugePng(10_000, 8_000)],
  ])("refuses %s", async (_name, rejected, make) => {
    const body = await make();
    const { id, uploadUrl } = await start(body);
    expect(await send(uploadUrl, body)).toBe(200);
    expect(await finish(id)).toMatchObject({ status: 422, code: "FILE_REJECTED", rejected });
    expect(await statusOf(id)).toBe("deleting");
    expect(await storage.read(`incoming/${id}`, 1e9)).toBe("missing");
    expect((await finish(id)).code).toBe("NOT_FOUND");
  });

  it("refuses more than 10 MB, in the request and in the storage", async () => {
    const body = { purpose: "courseImage", contentType: "image/png", byteSize: 10 * 1024 ** 2 + 1 };
    expect(await manager.call("POST", "/staff/files", body)).toMatchObject({
      code: "VALIDATION",
      fields: ["byteSize"],
    });
    const { id } = await start(small);
    // The link would stop this. Some other storage might not.
    await storage.writeImage(`incoming/${id}`, Buffer.alloc(body.byteSize, small));
    expect(await finish(id)).toMatchObject({ rejected: "tooLarge" });
  });

  it("still takes almost 40 million pixels", async () => {
    expect(await upload(hugePng(8_000, 4_990))).toMatchObject({ width: 1600, height: 900 });
  });

  it("gives one answer when it is finished twice at the same time", async () => {
    const { id, uploadUrl } = await start(small);
    await send(uploadUrl, small);
    const answers = await Promise.all([finish(id), finish(id), finish(id)]);
    const [first] = answers;
    expect(first?.status).toBe(200);
    for (const answer of answers) expect(answer).toEqual(first);
  });

  it("waits while the storage is down", async () => {
    const { id, uploadUrl } = await start(small);
    await send(uploadUrl, small);
    await line.whileCut(async () => {
      expect(await finish(id)).toMatchObject({ status: 503, code: "STORAGE_UNAVAILABLE" });
      expect(await statusOf(id)).toBe("pending");
    });
    expect((await finish(id)).status).toBe(200);
  });

  it("can be finished again after the server stopped halfway", async () => {
    const { id, uploadUrl } = await start(small);
    await send(uploadUrl, small);
    // The image was written, but the row never heard of it.
    await storage.writeImage(`public/${id}.webp`, Buffer.from("half"));
    const { data } = await finish(id);
    const response = await fetch(fileSchema.parse(data).url);
    expect((await response.arrayBuffer()).byteLength).toBe((await fileRow(id))?.byteSize);
  });

  it("is only for people who may change what it is for", async () => {
    const editor = await staff.person("subAdmin", "site.edit");
    const ask = (by: typeof manager, purpose: string) =>
      by.call("POST", "/staff/files", { purpose, contentType: "image/png", byteSize: 1 });
    for (const purpose of ["courseImage", "gradeIcon"]) {
      expect((await ask(manager, purpose)).status).toBe(200);
      expect((await ask(editor, purpose)).code).toBe("FORBIDDEN");
    }
    for (const purpose of ["mentorPhoto", "banner"]) {
      expect((await ask(editor, purpose)).status).toBe(200);
      expect((await ask(manager, purpose)).code).toBe("FORBIDDEN");
    }
    const { id, uploadUrl } = await start(small);
    await send(uploadUrl, small);
    expect((await finish(id, boss)).code).toBe("NOT_FOUND");
  });

  it("is refused after 20 that were never finished, and after 30 in a minute", async () => {
    const person = await staff.person("subAdmin", "catalog.manageCourses");
    const body = { purpose: "courseImage", contentType: "image/png", byteSize: 1 };
    const ask = async () => (await person.call("POST", "/staff/files", body)).code ?? "ok";
    const several = async (times: number) => {
      const answers = [];
      for (let time = 0; time < times; time++) answers.push(await ask());
      return new Set(answers);
    };
    const giveUp = () =>
      staff.db
        .update(files)
        .set({ status: "deleting", deletingAt: sql`now()` })
        .where(eq(files.uploadedBy, person.id));
    expect(await several(20)).toEqual(new Set(["ok"]));
    expect(await ask()).toBe("RATE_LIMITED");
    await giveUp();
    expect(await several(9)).toEqual(new Set(["ok"]));
    await giveUp();
    expect(await ask()).toBe("RATE_LIMITED");
    expect((await manager.call("POST", "/staff/files", body)).status).toBe(200);
  });
});

describe("an image of a course", () => {
  it("has one place, and only the person who uploaded it can put it there", async () => {
    const [id, other] = [await newCourse(), await newCourse()];
    const file = await upload();
    const pending = await start(small);
    const wrong = [
      (await upload(small, "gradeIcon")).id,
      (await upload(small, "courseImage", boss)).id,
      pending.id,
      "00000000-0000-7000-8000-000000000000",
    ];
    for (const imageFileId of wrong)
      expect(await saveListing(id, { imageFileId })).toMatchObject({ fields: ["imageFileId"] });

    await ok(saveListing(id, { imageFileId: file.id }));
    expect((await details(id)).image).toEqual(file);
    expect(await saveListing(other, { imageFileId: file.id })).toMatchObject({
      fields: ["imageFileId"],
    });
    expect((await details(other)).image).toBeNull();
  });

  it("makes room for the next one in a draft course", async () => {
    const id = await newCourse();
    const [first, second] = [await upload(), await upload()];
    await ok(saveListing(id, { imageFileId: first.id }));
    await ok(saveListing(id, { priceTaka: 1 }));
    expect(await statusOf(first.id)).toBe("used");
    await ok(saveListing(id, { imageFileId: second.id }));
    expect([await statusOf(first.id), await statusOf(second.id)]).toEqual(["deleting", "used"]);
    await ok(saveListing(id, { imageFileId: null }));
    expect(await statusOf(second.id)).toBe("deleting");
  });

  it("waits next to the one on the site until someone puts it there", async () => {
    const id = await newCourse();
    await complete(id);
    await move(id, "publish");
    await assign(id);
    const live = (await details(id)).image?.id ?? "";
    const [first, second, third] = [await upload(), await upload(), await upload()];
    const all = async () => {
      const ids = [live, first.id, second.id, third.id];
      return (await Promise.all(ids.map(statusOf))).join(" ");
    };

    await ok(saveListing(id, { imageFileId: first.id }));
    expect(await all()).toBe("used used ready ready");
    expect(await details(id)).toMatchObject({ image: { id: live }, drafts: { image: first } });
    const seen = await teacher.call("GET", `/staff/courses/${id}`);
    expect(seen.data).toMatchObject({ drafts: { image: null, listing: null } });

    await ok(saveListing(id, { imageFileId: second.id }));
    expect(await all()).toBe("used deleting used ready");
    expect((await press(id, "reset")).status).toBe(204);
    expect(await all()).toBe("used deleting deleting ready");
    expect((await details(id)).image?.id).toBe(live);

    await ok(saveListing(id, { imageFileId: third.id }));
    // Another change next to it leaves it alone.
    await ok(saveListing(id, { priceTaka: 9 }));
    expect((await press(id, "apply")).status).toBe(204);
    expect(await all()).toBe("deleting deleting deleting used");
    expect(await details(id)).toMatchObject({ image: third, drafts: { image: null } });
  });

  it("goes back to waiting for nothing when the live one is chosen again", async () => {
    const id = await newCourse();
    await complete(id);
    await move(id, "publish");
    const live = (await details(id)).image?.id ?? "";
    const next = await upload();
    await ok(saveListing(id, { imageFileId: next.id }));
    await ok(saveListing(id, { imageFileId: live }));
    expect((await details(id)).drafts.listing).toBeNull();
    expect([await statusOf(live), await statusOf(next.id)]).toEqual(["used", "deleting"]);
  });

  it("stays as it was when the change fails at the end", async () => {
    const id = await newCourse();
    const [first, second] = [await upload(), await upload()];
    await ok(saveListing(id, { imageFileId: first.id }));
    await staff.refuseAudit("course.listingChanged", async () => {
      // The display too: an entry about only the same field again would not be written.
      const change = { imageFileId: second.id, display: { showRating: false } };
      expect((await saveListing(id, change)).status).toBe(500);
    });
    expect([await statusOf(first.id), await statusOf(second.id)]).toEqual(["used", "ready"]);
  });

  it("can come back after it was replaced", async () => {
    const id = await newCourse();
    const [first, second] = [await upload(), await upload()];
    await ok(saveListing(id, { imageFileId: first.id }));
    await ok(saveListing(id, { imageFileId: second.id }));
    const again = fileSchema.parse(
      (await manager.call("POST", `/staff/files/${first.id}/copy`)).data,
    );
    expect(again).toMatchObject({ width: first.width, height: first.height });
    await ok(saveListing(id, { imageFileId: again.id }));
    expect(await get(again.url)).toBe(200);

    const photo = await upload(small, "mentorPhoto", boss);
    expect((await manager.call("POST", `/staff/files/${photo.id}/copy`)).code).toBe("FORBIDDEN");
    const { id: pending } = await start(small);
    expect((await manager.call("POST", `/staff/files/${pending}/copy`)).code).toBe("NOT_FOUND");
  });
});

it("the icon of a class waits and changes in the same way", async () => {
  const find = async () => {
    const { grades } = gradeListSchema.parse((await manager.call("GET", "/staff/grades")).data);
    const found = grades.find(({ id }) => id === grade.ssc);
    if (!found) throw new Error("Expected the class");
    return found;
  };
  const save = async (iconFileId: string | null) => {
    const { name, description, institution, hasGroups, isHidden, draftVersion } = await find();
    const value = { name, description, institution, hasGroups, isHidden, iconFileId };
    return manager.call("PUT", `/staff/grades/${grade.ssc}`, { draftVersion, value });
  };
  const button = async (name: string) => {
    const { version, draftVersion } = await find();
    return manager.call("POST", `/staff/grades/${grade.ssc}/${name}`, { version, draftVersion });
  };
  const icon = () => upload(small, "gradeIcon");
  const icons = [await icon(), await icon(), await icon()];
  const all = async () =>
    (await Promise.all(icons.map(({ id }) => statusOf(id)))).join(" ");
  const [first, second, third] = icons;

  await ok(save(first?.id ?? ""));
  expect(await find()).toMatchObject({ icon: null, draftIcon: first });
  await ok(button("apply"));
  expect(await find()).toMatchObject({ icon: first, draftIcon: null });
  await ok(save(second?.id ?? ""));
  expect(await all()).toBe("used used ready");
  await ok(button("reset"));
  expect(await all()).toBe("used deleting ready");
  await ok(save(third?.id ?? ""));
  await ok(button("apply"));
  expect(await all()).toBe("deleting deleting used");
  expect(await save((await upload()).id)).toMatchObject({ fields: ["value.iconFileId"] });
});

describe("cleaning up", () => {
  const clean = () => staff.app.get(FileCleaner).run();
  const age = (id: string, column: "created_at" | "ready_at" | "deleting_at", time: string) =>
    staff.db.execute(
      sql`update platform.files set ${sql.identifier(column)} = now() - ${time}::interval where id = ${id}`,
    );

  it("takes what nobody finished or used, each after its own time", async () => {
    const { id: pending } = await start(small);
    const { id: ready } = await upload();
    await age(pending, "created_at", "23 hours");
    await age(ready, "ready_at", "167 hours");
    await clean();
    expect([await statusOf(pending), await statusOf(ready)]).toEqual(["pending", "ready"]);

    await age(pending, "created_at", "25 hours");
    await age(ready, "ready_at", "169 hours");
    await clean();
    expect([await statusOf(pending), await statusOf(ready)]).toEqual(["deleting", "deleting"]);
  });

  it("deletes a replaced image after a day, not before", async () => {
    const course = await newCourse();
    const [old, live] = [await upload(), await upload()];
    await ok(saveListing(course, { imageFileId: old.id }));
    await ok(saveListing(course, { imageFileId: live.id }));
    await age(old.id, "deleting_at", "23 hours");
    await clean();
    expect([await statusOf(old.id), await get(old.url)]).toEqual(["deleting", 200]);

    await age(old.id, "deleting_at", "25 hours");
    await line.whileCut(async () => expect(await clean()).toBe(0));
    expect([await statusOf(old.id), await get(old.url)]).toEqual(["deleting", 200]);

    expect(await clean()).toBe(1);
    expect([await statusOf(old.id), await get(old.url)]).toEqual([undefined, 404]);
    expect([await statusOf(live.id), await get(live.url)]).toEqual(["used", 200]);
  });

  it("does not mind that an image is gone already", async () => {
    const { id } = await upload();
    await storage.remove(`public/${id}.webp`);
    await age(id, "ready_at", "8 days");
    await clean();
    await age(id, "deleting_at", "2 days");
    expect(await clean()).toBe(1);
    expect(await statusOf(id)).toBeUndefined();
  });

  it("leaves an image alone that is put on a page at that moment", async () => {
    const { id } = await upload();
    await age(id, "ready_at", "8 days");
    let cleaning: Promise<number> | undefined;
    await staff.db.transaction(async (tx) => {
      await useFile(tx, manager.id, "courseImage", id, "imageFileId");
      cleaning = clean();
      await waitForLock();
    });
    await cleaning;
    expect(await statusOf(id)).toBe("used");
  });

  it("is too late to use when the cleaning came first", async () => {
    const { id } = await upload();
    const course = await newCourse();
    let saving: ReturnType<typeof saveListing> | undefined;
    await staff.db.transaction(async (tx) => {
      await tx
        .update(files)
        .set({ status: "deleting", deletingAt: sql`now()` })
        .where(eq(files.id, id));
      saving = saveListing(course, { imageFileId: id });
      await waitForLock();
    });
    expect(await saving).toMatchObject({ fields: ["imageFileId"] });
    expect((await details(course)).image).toBeNull();
  });

  it("is done by one server at a time", async () => {
    const { id } = await upload();
    await age(id, "ready_at", "8 days");
    let first: Promise<number> | undefined;
    await staff.db.transaction(async (tx) => {
      // Holds the first one up in the middle of its work.
      await tx.select().from(files).where(eq(files.id, id)).for("update");
      first = clean();
      await waitForLock();
      expect(await clean()).toBe(0);
      expect(await statusOf(id)).toBe("ready");
    });
    await first;
    expect(await statusOf(id)).toBe("deleting");
  });
});

/** Random dots, so half of the file is really half of the picture. */
function noise() {
  const [width, height] = [300, 300];
  const dots = Buffer.from(Array.from({ length: width * height * 3 }, (_, i) => (i * i * 7919) % 251));
  return sharp(dots, { raw: { width, height, channels: 3 } });
}
const cut = (file: Buffer) => file.subarray(0, file.length / 2);

/** One colour, so it takes almost no room. Made by hand, because drawing it would take long. */
function hugePng(width: number, height: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // One bit for each pixel, grey.
  header.set([1, 0, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from("\x89PNG\r\n\x1a\n", "latin1"),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc((Math.ceil(width / 8) + 1) * height))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
