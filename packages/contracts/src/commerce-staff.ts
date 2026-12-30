import { z } from "zod";
import { paymentKinds, paymentProviderSchema } from "./commerce.ts";
import { localizedTextSchema, plainText } from "./text.ts";

// Checking payments: the staff look in the app of the provider, and say here what they saw. Answers
// hold phone numbers and whole Transaction IDs, because nothing can be compared without them.

const time = z.iso.datetime();

const buyerSchema = z.object({ id: z.uuid(), name: z.string(), email: z.string() });
const orderedCourseSchema = z.object({ id: z.uuid(), title: localizedTextSchema });

/** How many proofs wait for someone. */
const waiting = z.int();

const receivingNumberSchema = z.object({
  id: z.uuid(),
  provider: paymentProviderSchema,
  number: z.string(),
  kind: z.enum(paymentKinds),
  /** False: students do not see it any more, but money may still be on its way to it. */
  active: z.boolean(),
});
export type ReceivingNumber = z.infer<typeof receivingNumberSchema>;

/** Query of GET /staff/payment-attempts. */
export const attemptListQuerySchema = z.object({
  /** The id of the last one already shown, to get the next ones. */
  after: z.uuid().optional(),
});
export type AttemptListQuery = z.infer<typeof attemptListQuerySchema>;

/** The proofs nobody has checked yet, the oldest first. */
export const attemptListSchema = z.object({
  attempts: z.array(
    z.object({
      id: z.uuid(),
      orderNumber: z.string(),
      student: buyerSchema,
      courses: z.array(orderedCourseSchema.extend({ priceTaka: z.int() })),
      totalTaka: z.int(),
      sentAt: time,
      transactionId: z.string().nullable(),
      /** The phone number the money came from, or only its last digits. */
      sender: z.string().nullable(),
      /** The number of ours this student says it went to. */
      numberId: z.uuid().nullable(),
      /** Bought by the person who is asking, who may not decide on it. */
      isOwn: z.boolean(),
      /** This student already has every one of these courses. */
      ownsAll: z.boolean(),
    }),
  ),
  more: z.boolean(),
  waiting,
  /** Every number that money can have come to. */
  numbers: z.array(receivingNumberSchema),
});
export type AttemptList = z.infer<typeof attemptListSchema>;

export const attemptParamsSchema = z.object({ id: z.uuid() });
export type AttemptParams = z.infer<typeof attemptParamsSchema>;

const transactionId = plainText(1, 64).refine((value) => /[\p{L}\p{N}]/u.test(value));

/** Query of GET /staff/transaction-ids. */
export const transactionIdQuerySchema = z.object({ provider: paymentProviderSchema, id: transactionId });
export type TransactionIdQuery = z.infer<typeof transactionIdQuerySchema>;

/** The order whose payment has this ID already. Empty: it is new. */
export const transactionIdUseSchema = z.object({ usedBy: z.string().nullable() });
export type TransactionIdUse = z.infer<typeof transactionIdUseSchema>;

export const paymentOutcomes = [
  /** Enough money, so the courses open. */
  "settled",
  /** The money is written down, but it is less than the price. */
  "underpaid",
  /** The money is written down, but this student has all the courses already. */
  "alreadyOwned",
] as const;
export type PaymentOutcome = (typeof paymentOutcomes)[number];

/** What will happen with this much money. The page shows it first, and the server compares. */
export function paymentOutcome(
  amountTaka: number,
  { totalTaka, ownsAll }: { totalTaka: number; ownsAll: boolean },
): PaymentOutcome {
  if (amountTaka < totalTaka) return "underpaid";
  return ownsAll ? "alreadyOwned" : "settled";
}

/** Body of POST /staff/payment-attempts/:id/confirm: what the app of the provider shows. */
export const confirmRequestSchema = z.strictObject({
  numberId: z.uuid(),
  amountTaka: z.int().positive().max(1_000_000),
  transactionId,
  receivedAt: time,
  /** What the page said would happen. When that is no longer true, nothing is done. */
  outcome: z.enum(paymentOutcomes),
});
export type ConfirmRequest = z.infer<typeof confirmRequestSchema>;

/** Body of POST /staff/payment-attempts/:id/reject. The student reads the reason as it is. */
export const rejectRequestSchema = z.strictObject({ reason: plainText(3, 500) });
export type RejectRequest = z.infer<typeof rejectRequestSchema>;

export const paymentPeriods = ["today", "thisMonth", "lastMonth", "all"] as const;
export type PaymentPeriod = (typeof paymentPeriods)[number];

/** Query of GET /staff/payments. */
export const paymentListQuerySchema = z.object({
  /** A name, an email address, an order number or a Transaction ID. */
  search: plainText(2, 100).optional(),
  courseId: z.uuid().optional(),
  /** When it was checked. */
  period: z.enum(paymentPeriods).default("thisMonth"),
  after: z.uuid().optional(),
});
export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;

/** Money that came, the latest first. Also the money that opened no course. */
export const paymentListSchema = z.object({
  payments: z.array(
    z.object({
      id: z.uuid(),
      orderNumber: z.string(),
      student: buyerSchema,
      /** `isOpen` is false for the few seconds until the course opens, and when it never does. */
      courses: z.array(orderedCourseSchema.extend({ isOpen: z.boolean() })),
      outcome: z.enum(paymentOutcomes),
      amountTaka: z.int(),
      /** The price of the order. */
      totalTaka: z.int(),
      number: receivingNumberSchema.omit({ active: true }),
      transactionId: z.string(),
      receivedAt: time,
      checkedAt: time,
      checkedBy: z.string(),
    }),
  ),
  more: z.boolean(),
  waiting,
  /** Every course that money ever came for, to choose from. */
  courses: z.array(orderedCourseSchema),
});
export type PaymentList = z.infer<typeof paymentListSchema>;
