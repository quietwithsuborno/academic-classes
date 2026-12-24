import { z } from "zod";
import { fileRejections } from "./files.ts";
import { sessionEndReasons } from "./identity.ts";

/** The web app picks its Bangla or English text by this code, so a code never changes its meaning. */
export const errorCodes = [
  "VALIDATION",
  "UNAUTHENTICATED",
  "SESSION_REVOKED",
  "FORBIDDEN",
  "NOT_FOUND",
  "DEVICE_CHANGES_USED_UP",
  "LOGIN_EXPIRED",
  "LAST_SUPER_ADMIN",
  "INVITATION_EXISTS",
  /** Someone else saved in between. Nothing of this request was saved. */
  "VERSION_CONFLICT",
  "SLUG_TAKEN",
  "NAME_TAKEN",
  /** Not possible for a course in this state, such as archiving a draft. */
  "COURSE_STATE",
  /** Something is missing before a course can be on the site. "fields" names it. */
  "COURSE_NOT_READY",
  /** A change of class leaves out a subject of the course. */
  "SUBJECTS_UNDECIDED",
  /** A paid lecture of a course this person does not have. */
  "LECTURE_LOCKED",
  /** The waiting changes hold something a Teacher may not put on the site. */
  "NEEDS_ADMIN",
  /** No such video or playlist, or it is private. */
  "YOUTUBE_NOT_FOUND",
  /** YouTube does not answer, or the key for it is missing. */
  "YOUTUBE_UNAVAILABLE",
  /** The uploaded file was not taken. "rejected" says why. */
  "FILE_REJECTED",
  /** The place where images are kept does not answer. */
  "STORAGE_UNAVAILABLE",
  "IN_USE",
  "PAYLOAD_TOO_LARGE",
  "RATE_LIMITED",
  "INTERNAL",
] as const;
export type ErrorCode = (typeof errorCodes)[number];

/** Every error the API sends looks like this. */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.enum(errorCodes),
    /** Also in the server log, so a screenshot is enough to find what happened. */
    requestId: z.string(),
    /** Which parts of the request were wrong, for example "items.0.count". */
    fields: z.array(z.object({ path: z.string(), code: z.enum(["INVALID", "MISSING"]) })).optional(),
    /** Only with SESSION_REVOKED: why the login was ended. */
    reason: z.enum(sessionEndReasons).optional(),
    /** Only with FILE_REJECTED. */
    rejected: z.enum(fileRejections).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type ErrorDetails = Pick<ErrorResponse["error"], "fields" | "reason" | "rejected">;
