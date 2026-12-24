import { connect, createServer, type Socket } from "node:net";
import { fileSchema, newFileSchema } from "@academic-classes/contracts/files";
import { files } from "@academic-classes/db";
import { eq } from "drizzle-orm";
import type { Redis } from "ioredis";
import sharp from "sharp";
import { VALKEY } from "../src/infrastructure/valkey.module.js";
import { manager, staff } from "./course-app.js";
import type { Person } from "./staff-app.js";

// Uploading images the way the web app does, for the tests.

/** Stands between the API and the storage, so a test can take the storage away. */
export async function startStorageLine(target: string) {
  const { hostname, port } = new URL(target);
  const open = new Set<Socket>();
  let cut = false;
  const server = createServer((near) => {
    if (cut) return void near.destroy();
    const far = connect(Number(port), hostname);
    for (const [from, to] of [
      [near, far],
      [far, near],
    ] as const) {
      open.add(from);
      from.pipe(to);
      from.on("error", () => to.destroy());
      from.on("close", () => {
        open.delete(from);
        to.destroy();
      });
    }
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  return {
    url: `http://127.0.0.1:${address.port}`,
    async whileCut(run: () => Promise<void>) {
      cut = true;
      for (const socket of open) socket.destroy();
      try {
        await run();
      } finally {
        cut = false;
      }
    },
    close: () => {
      for (const socket of open) socket.destroy();
      server.close();
    },
  };
}

export const picture = (width = 320, height = 180) =>
  sharp({ create: { width, height, channels: 3, background: "#cc0066" } });

export async function start(body: Buffer, purpose = "courseImage", by: Person = manager) {
  // The tests upload much faster than a person.
  await staff.app.get<Redis>(VALKEY).del(`rate:FilesController.start:${by.id}`);
  const request = { purpose, contentType: "image/jpeg", byteSize: body.length };
  const answer = await by.call("POST", "/staff/files", request);
  return newFileSchema.parse(answer.data);
}
export const send = (url: string, body: Buffer, contentType = "image/jpeg") =>
  fetch(url, {
    method: "PUT",
    headers: { "content-type": contentType },
    body: new Uint8Array(body),
  }).then(({ status }) => status);
export const finish = (id: string, by: Person = manager) =>
  by.call("POST", `/staff/files/${id}/finish`);

/** All three steps. */
export async function upload(body?: Buffer, purpose = "courseImage", by: Person = manager) {
  const file = body ?? (await picture().jpeg().toBuffer());
  const { id, uploadUrl } = await start(file, purpose, by);
  await send(uploadUrl, file);
  return fileSchema.parse((await finish(id, by)).data);
}

export async function fileRow(id: string) {
  const [row] = await staff.db.select().from(files).where(eq(files.id, id));
  return row;
}
export const statusOf = async (id: string) => (await fileRow(id))?.status;
