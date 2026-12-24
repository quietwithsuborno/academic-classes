import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  PutBucketLifecycleConfigurationCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { StorageSettings } from "../config/env.js";

// This file loads no NestJS, so the commands that use it start fast.

export function connectStorage(settings: StorageSettings) {
  return new S3Client({
    endpoint: settings.STORAGE_ENDPOINT,
    region: settings.STORAGE_REGION,
    credentials: {
      accessKeyId: settings.STORAGE_ACCESS_KEY,
      secretAccessKey: settings.STORAGE_SECRET_KEY,
    },
    // Not every storage has an own host name for each bucket.
    forcePathStyle: true,
    // The checksums that AWS added later are not known to every other storage.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 2,
    requestHandler: { connectionTimeout: 3_000, requestTimeout: 15_000, throwOnRequestTimeout: true },
  });
}

export const writeImage = (client: S3Client, bucket: string, key: string, body: Buffer) =>
  client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: "image/webp",
      // A key is never used again for something else.
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

/** Creates the bucket with its rules, or sets the rules again when it is there already. */
export async function setupStorage(settings: StorageSettings, webOrigin: string) {
  const client = connectStorage(settings);
  const Bucket = settings.STORAGE_BUCKET;
  try {
    try {
      await client.send(new CreateBucketCommand({ Bucket }));
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "BucketAlreadyOwnedByYou") throw error;
    }
    // Anyone may read an image whose address they know. Nobody may list or write.
    const Policy = JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: "*",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${Bucket}/public/*`],
        },
      ],
    });
    await client.send(new PutBucketPolicyCommand({ Bucket, Policy }));
    // Staff upload straight from the web app, with a signed link.
    const upload = {
      AllowedOrigins: [webOrigin],
      AllowedMethods: ["PUT"],
      AllowedHeaders: ["content-type"],
      MaxAgeSeconds: 3600,
    };
    await client.send(
      new PutBucketCorsCommand({ Bucket, CORSConfiguration: { CORSRules: [upload] } }),
    );
    // What the API could not clean up. An upload that was taken is gone from there long before.
    const forgotten = {
      ID: "incoming",
      Status: "Enabled" as const,
      Filter: { Prefix: "incoming/" },
      Expiration: { Days: 1 },
    };
    await client.send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket,
        LifecycleConfiguration: { Rules: [forgotten] },
      }),
    );
  } finally {
    client.destroy();
  }
}
