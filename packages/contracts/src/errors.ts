import { z } from "zod";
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
    fields: z.array(z.object({ path: z.string(), code: z.enum(["INVALID"]) })).optional(),
    /** Only with SESSION_REVOKED: why the login was ended. */
    reason: z.enum(sessionEndReasons).optional(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
export type ErrorDetails = Pick<ErrorResponse["error"], "fields" | "reason">;
