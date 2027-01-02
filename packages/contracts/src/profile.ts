import { z } from "zod";
import { devicesResponseSchema, sessionEndReasons, userStatuses } from "./identity.ts";
import { auditEntrySchema, suspensionSchema, userSummarySchema } from "./staff.ts";
import { localizedTextSchema, plainText } from "./text.ts";

// What students say about themselves, and what staff see of a student's account. "Student" here is
// everyone who has logged in and is not staff, with or without a course.

const time = z.iso.datetime();
const gradeSchema = z.object({ id: z.uuid(), name: localizedTextSchema });

/** Answer of GET /me/profile. */
export const myProfileSchema = z.object({
  /** The class the student is in. Empty until the student chooses one. */
  grade: gradeSchema.nullable(),
});
export type MyProfile = z.infer<typeof myProfileSchema>;

/** Body of PUT /me/profile. The class is one of GET /grades. */
export const myProfileRequestSchema = z.strictObject({ gradeId: z.uuid() });
export type MyProfileRequest = z.infer<typeof myProfileRequestSchema>;

// ---------- For staff with "identity.manageUsers" ----------

/** The place in the list after which the next page starts: when that person logged in, and the id. */
const cursor = z.templateLiteral([z.iso.datetime({ precision: 6 }), "_", z.uuid()]);

/** Query of GET /students. */
export const studentSearchSchema = z.object({
  /** A part of the name or the email address. */
  search: plainText(2, 100).optional(),
  status: z.enum(userStatuses).optional(),
  /** `next` of the page before. */
  after: cursor.optional(),
});
export type StudentSearch = z.infer<typeof studentSearchSchema>;

const studentAccountSchema = userSummarySchema.omit({ staffRole: true });

/** The people who logged in last come first. */
export const studentListSchema = z.object({
  students: z.array(
    studentAccountSchema.extend({
      grade: gradeSchema.nullable(),
      /** Only the ones that are open now, the newest first. */
      courses: z.array(z.object({ id: z.uuid(), title: localizedTextSchema })),
    }),
  ),
  /** Send it as `after` to get the next page. Empty on the last one. */
  next: z.string().nullable(),
});
export type StudentList = z.infer<typeof studentListSchema>;

/** Answer of GET /students/:id. Somebody of the staff is not found here. */
export const studentDetailsSchema = studentAccountSchema.extend({
  ...devicesResponseSchema.shape,
  /** The latest logins. */
  logins: z.array(
    z.object({
      id: z.uuid(),
      os: z.string(),
      browser: z.string(),
      startedAt: time,
      lastUsedAt: time,
      expiresAt: time,
      endedAt: time.nullable(),
      endReason: z.enum(sessionEndReasons).nullable(),
    }),
  ),
  /** Empty when the account is not suspended. */
  suspension: suspensionSchema.nullable(),
  /** Empty when it could not be read. The account itself can still be looked after then. */
  study: z
    .object({
      grade: gradeSchema.nullable(),
      /** Also the ones that have ended, the newest first. */
      courses: z.array(
        z.object({
          id: z.uuid(),
          title: localizedTextSchema,
          grade: gradeSchema,
          /** The first day this person had it. */
          since: time,
          /** The last day of access, in Dhaka. Empty: for ever, or it was taken back. */
          lastDay: z.iso.date().nullable(),
          /** Can be opened now. */
          isOpen: z.boolean(),
        }),
      ),
    })
    .nullable(),
});
export type StudentDetails = z.infer<typeof studentDetailsSchema>;

/** What the history of a student shows. Everything else in the audit log is for Super Admins. */
export const studentEvents = [
  "user.suspended",
  "user.unsuspended",
  "user.deviceChangesGranted",
  "device.replaced",
] as const;

/** Query of GET /students/:id/history. */
export const studentHistoryQuerySchema = z.object({
  /** The id of the last entry already shown, to get the older ones. */
  before: z.uuid().optional(),
});
export type StudentHistoryQuery = z.infer<typeof studentHistoryQuerySchema>;

/** Newest first. */
export const studentHistorySchema = z.object({
  entries: z.array(
    auditEntrySchema
      .omit({ targetType: true, targetId: true })
      .extend({ action: z.enum(studentEvents) }),
  ),
  more: z.boolean(),
});
export type StudentHistory = z.infer<typeof studentHistorySchema>;
