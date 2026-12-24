import {
  type FilePurpose,
  type FileRejection,
  maxUploadBytes,
  type NewFile,
  type NewFileRequest,
  type StoredFile,
} from "@academic-classes/contracts/files";
import type { Permission } from "@academic-classes/contracts/identity";
import { type Database, files, type Transaction } from "@academic-classes/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { and, count, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { Storage } from "../../infrastructure/storage.js";
import { authorize } from "../identity/index.js";
import { prepareImage } from "./image.js";
import { atMost } from "./slots.js";

/** Images prepared at the same time. Each one needs a lot of memory. */
const AT_ONCE = 2;
const MOST_UNFINISHED = 20;

const permissionFor: Record<FilePurpose, Permission> = {
  courseImage: "catalog.manageCourses",
  gradeIcon: "catalog.manageCourses",
  mentorPhoto: "site.edit",
  banner: "site.edit",
};

export const incomingKey = (id: string) => `incoming/${id}`;
const publicKey = (id: string) => `public/${id}.webp`;

type File = typeof files.$inferSelect;

/** Images on their way from a browser to a page. */
@Injectable()
export class FileStore {
  private readonly logger = new Logger(FileStore.name);
  private readonly inTurn = atMost(AT_ONCE);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
    private readonly storage: Storage,
  ) {}

  async start(userId: string, request: NewFileRequest): Promise<NewFile> {
    const { purpose, contentType, byteSize } = request;
    const id = await this.db.transaction(async (tx) => {
      await authorize(tx, userId, permissionFor[purpose]);
      const [unfinished] = await tx
        .select({ count: count() })
        .from(files)
        .where(
          and(
            eq(files.status, "pending"),
            eq(files.uploadedBy, userId),
            gt(files.createdAt, sql`now() - interval '1 hour'`),
          ),
        );
      if (unfinished && unfinished.count >= MOST_UNFINISHED) throw new ApiError("RATE_LIMITED");
      return this.add(tx, userId, purpose);
    });
    return { id, uploadUrl: await this.storage.uploadLink(incomingKey(id), contentType, byteSize) };
  }

  /**
   * Checks what was uploaded and makes the image for the site from it. Calling it twice gives the
   * same answer. No transaction is open while it works on the image, because that takes a while.
   */
  finish(userId: string, id: string): Promise<StoredFile> {
    return this.inTurn(async () => {
      const file = await this.ownFile(userId, id);
      if (file.status !== "pending") return this.view(file);

      const original = await this.storage.read(incomingKey(id), maxUploadBytes);
      if (original === "missing") {
        // Another call may just have finished it. If not, the upload can still come.
        const now = await this.ownFile(userId, id);
        if (now.status === "pending") throw this.rejected(id, "missing");
        return this.view(now);
      }
      const image = original === "tooLarge" ? original : await prepareImage(original, file.purpose);
      if (typeof image === "string") {
        await this.db
          .update(files)
          .set({ status: "deleting", deletingAt: sql`now()` })
          .where(and(eq(files.id, id), eq(files.status, "pending")));
        await this.dropUpload(id);
        throw this.rejected(id, image);
      }

      const { body, width, height } = image;
      await this.storage.writeImage(file.objectKey, body);
      const ready = await this.markReady(id, { width, height, byteSize: body.length });
      await this.dropUpload(id);
      return this.view(ready ?? (await this.ownFile(userId, id)));
    });
  }

  /**
   * The same image once more, as a new file. For a copy of a course, and to bring back an image
   * that was replaced: the old one stays for a day.
   */
  async copy(userId: string, id: string): Promise<StoredFile> {
    const [source] = await this.db.select().from(files).where(eq(files.id, id));
    if (!source?.readyAt) throw new ApiError("NOT_FOUND");
    const { purpose, objectKey, width, height, byteSize } = source;
    const newId = await this.db.transaction(async (tx) => {
      await authorize(tx, userId, permissionFor[purpose]);
      return this.add(tx, userId, purpose);
    });
    // Until it is ready the new row is an unfinished upload, so a failure leaves nothing behind.
    if ((await this.storage.copy(objectKey, publicKey(newId))) === "missing") {
      throw new ApiError("NOT_FOUND");
    }
    const copy = await this.markReady(newId, { width, height, byteSize });
    if (!copy) throw new ApiError("NOT_FOUND");
    return this.view(copy);
  }

  /** By id, for the pages that show them. */
  async views(
    db: Pick<Database, "select">,
    ids: (string | null | undefined)[],
  ): Promise<Map<string, StoredFile>> {
    const wanted = ids.filter((id) => typeof id === "string");
    if (wanted.length === 0) return new Map();
    const rows = await db.select().from(files).where(inArray(files.id, wanted));
    return new Map(rows.map((row) => [row.id, this.view(row)]));
  }

  private async add(tx: Transaction, uploadedBy: string, purpose: FilePurpose): Promise<string> {
    const [{ id }] = (await tx.execute<{ id: string }>(sql`select uuidv7() as id`)).rows as [
      { id: string },
    ];
    await tx.insert(files).values({ id, purpose, uploadedBy, objectKey: publicKey(id) });
    return id;
  }

  /** Someone else's file does not exist, and neither does one that is on its way out. */
  private async ownFile(userId: string, id: string): Promise<File> {
    const [file] = await this.db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.uploadedBy, userId), ne(files.status, "deleting")));
    if (!file) throw new ApiError("NOT_FOUND");
    return file;
  }

  /** The browser's own file is not needed any more. What stays behind, the storage deletes itself. */
  private async dropUpload(id: string) {
    await this.storage.remove(incomingKey(id)).catch(() => undefined);
  }

  /** Empty when it was not waiting for this any more. */
  private async markReady(
    id: string,
    size: Pick<File, "width" | "height" | "byteSize">,
  ): Promise<File | undefined> {
    const [file] = await this.db
      .update(files)
      .set({ ...size, status: "ready", contentType: "image/webp", readyAt: sql`now()` })
      .where(and(eq(files.id, id), eq(files.status, "pending")))
      .returning();
    return file;
  }

  private rejected(id: string, rejected: FileRejection): ApiError {
    this.logger.warn({ fileId: id, rejected }, "An upload was not taken");
    return new ApiError("FILE_REJECTED", { rejected });
  }

  private view({ id, objectKey, width, height }: File): StoredFile {
    return {
      id,
      url: `${this.env.STORAGE_PUBLIC_URL}/${objectKey}`,
      width: width ?? 0,
      height: height ?? 0,
    };
  }
}
