import { z } from "zod";

// What one module tells another through an outbox. Checked when it is written and again when it is
// read. Only ids and terms: never a name, a phone number or a Transaction ID.

/** Until when a course stays open, as it was promised at the time of buying. */
const terms = {
  endsOn: z.iso.date().nullable(),
  afterEnd: z.enum(["always", "untilDate", "none"]).nullable(),
  visibleUntil: z.iso.date().nullable(),
};

export const paymentConfirmedSchema = z.strictObject({
  orderId: z.uuid(),
  studentId: z.uuid(),
  items: z
    .array(z.strictObject({ orderItemId: z.uuid(), courseId: z.uuid(), ...terms }))
    .min(1),
});
export type PaymentConfirmed = z.infer<typeof paymentConfirmedSchema>;

/** Why a payment was corrected. The correction, this event, the grant and the audit log all say the same word. */
export const correctionKinds = [
  /** The money is real, but it was not for this order. */
  "moved",
  /** There is no such money. */
  "neverCame",
] as const;
export type CorrectionKind = (typeof correctionKinds)[number];

/** One course of an order that is not paid after all. */
export const itemAccessRevocationRequestedSchema = z.strictObject({
  orderItemId: z.uuid(),
  studentId: z.uuid(),
  courseId: z.uuid(),
  reason: z.enum(correctionKinds),
  /** The same money pays for this course again, in another order of this student. */
  opensAgain: z.boolean().default(false),
});
export type ItemAccessRevocationRequested = z.infer<typeof itemAccessRevocationRequestedSchema>;

export const paymentProofRejectedSchema = z.strictObject({
  attemptId: z.uuid(),
  orderId: z.uuid(),
  studentId: z.uuid(),
});
export type PaymentProofRejected = z.infer<typeof paymentProofRejectedSchema>;

export const courseAccessGrantedSchema = z.strictObject({
  grantId: z.uuid(),
  studentId: z.uuid(),
  courseId: z.uuid(),
});
export type CourseAccessGranted = z.infer<typeof courseAccessGrantedSchema>;

/** A course that was open closed because its payment was wrong, and nothing else keeps it open. */
export const courseAccessRevokedSchema = z.strictObject({
  grantId: z.uuid(),
  studentId: z.uuid(),
  courseId: z.uuid(),
});
export type CourseAccessRevoked = z.infer<typeof courseAccessRevokedSchema>;
