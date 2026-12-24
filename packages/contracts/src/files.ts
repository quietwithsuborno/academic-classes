import { z } from "zod";

/** What an image is for. It decides who may upload it, its shape and its largest size. */
export const filePurposes = ["courseImage", "gradeIcon", "mentorPhoto", "banner"] as const;
export type FilePurpose = (typeof filePurposes)[number];

export const maxUploadBytes = 10 * 1024 * 1024;
export const uploadTypes = ["image/jpeg", "image/png", "image/webp"] as const;

/** Why an uploaded file was not taken. */
export const fileRejections = [
  /** Nothing was uploaded to the link yet. The upload can still be tried again. */
  "missing",
  /** Not a JPG, PNG or WebP, whatever its name says. */
  "type",
  "tooLarge",
  /** Too many pixels to open safely. */
  "tooManyPixels",
  "broken",
] as const;
export type FileRejection = (typeof fileRejections)[number];

/** Body of POST /staff/files. The name of the file is not wanted. */
export const newFileRequestSchema = z.strictObject({
  purpose: z.enum(filePurposes),
  contentType: z.enum(uploadTypes),
  byteSize: z.int().min(1).max(maxUploadBytes),
});
export type NewFileRequest = z.infer<typeof newFileRequestSchema>;

/**
 * Answer of POST /staff/files. The browser sends the file with PUT to "uploadUrl", with exactly the
 * content type and size it named, and then calls /finish. The link works for 5 minutes.
 */
export const newFileSchema = z.object({ id: z.uuid(), uploadUrl: z.url() });
export type NewFile = z.infer<typeof newFileSchema>;

/** An image that can be put somewhere, or is there already. */
export const fileSchema = z.object({
  id: z.uuid(),
  url: z.url(),
  width: z.int(),
  height: z.int(),
});
export type StoredFile = z.infer<typeof fileSchema>;

export const fileParamsSchema = z.object({ id: z.uuid() });
export type FileParams = z.infer<typeof fileParamsSchema>;
