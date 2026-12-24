import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Logger } from "@nestjs/common";
import type { StorageSettings } from "../config/env.js";
import { ApiError } from "../http/api-error.js";
import { connectStorage, writeImage } from "./storage-client.js";

const UPLOAD_SECONDS = 5 * 60;

/**
 * The bucket with all images. Everything under public/ can be read by anyone who knows its address,
 * nothing else can. Only this API writes there; browsers write to incoming/ with a signed link.
 */
export class Storage {
  private readonly logger = new Logger(Storage.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(settings: StorageSettings) {
    this.client = connectStorage(settings);
    this.bucket = settings.STORAGE_BUCKET;
  }

  /** A link for one PUT of exactly this type and size. Made here, without asking the storage. */
  uploadLink(key: string, contentType: string, byteSize: number): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: byteSize,
    });
    return getSignedUrl(this.client, command, {
      expiresIn: UPLOAD_SECONDS,
      signableHeaders: new Set(["content-type", "content-length"]),
    });
  }

  /** Stops before reading a file that is larger than allowed. */
  read(key: string, maxBytes: number): Promise<Buffer | "missing" | "tooLarge"> {
    return this.ask(async () => {
      try {
        const { Body, ContentLength } = await this.client.send(
          new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        );
        if (!Body || ContentLength === undefined) return "missing";
        if (ContentLength > maxBytes) {
          await Body.transformToWebStream().cancel();
          return "tooLarge";
        }
        return Buffer.from(await Body.transformToByteArray());
      } catch (error) {
        if (error instanceof NoSuchKey) return "missing";
        throw error;
      }
    });
  }

  async writeImage(key: string, body: Buffer) {
    await this.ask(() => writeImage(this.client, this.bucket, key, body));
  }

  copy(from: string, to: string): Promise<"copied" | "missing"> {
    return this.ask(async () => {
      try {
        await this.client.send(
          new CopyObjectCommand({ Bucket: this.bucket, Key: to, CopySource: `${this.bucket}/${from}` }),
        );
        return "copied";
      } catch (error) {
        if (error instanceof Error && error.name === "NoSuchKey") return "missing";
        throw error;
      }
    });
  }

  /** Nothing there is fine too. */
  async remove(key: string) {
    await this.ask(() => this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })));
  }

  close() {
    this.client.destroy();
  }

  private async ask<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      this.logger.error({ err: error }, "The storage did not do it");
      throw new ApiError("STORAGE_UNAVAILABLE");
    }
  }
}
