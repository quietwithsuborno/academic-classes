import { z } from "zod";
import { paymentKinds, paymentProviderSchema } from "./commerce.ts";
import { type CorrectionKind, correctionKinds } from "./events.ts";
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
      courses: z.array(
        orderedCourseSchema.extend({
          priceTaka: z.int(),
          /** This student can open it now. */
          isOwned: z.boolean(),
          /** Another order of this student with this course, paid or with proof that waits. */
          otherOrder: z.object({ orderNumber: z.string(), isPaid: z.boolean() }).nullable(),
        }),
      ),
      totalTaka: z.int(),
      orderedAt: time,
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

/** Whether the one who asks may correct a payment. `secondPerson`: they checked it, so another must. */
export const correctionRights = ["yes", "secondPerson", "no"] as const;
export type CorrectionRight = (typeof correctionRights)[number];

/** Money that came, the latest first. Also the money that opened no course. */
export const paymentListSchema = z.object({
  payments: z.array(
    z.object({
      id: z.uuid(),
      orderNumber: z.string(),
      student: buyerSchema,
      /** `isOpen` is false for the few seconds until the course opens, and when it never does. */
      courses: z.array(orderedCourseSchema.extend({ isOpen: z.boolean() })),
      /** What the check said. When `correction` is there, that one counts. */
      outcome: z.enum(paymentOutcomes),
      /** The last one. The order, student and courses are the ones the money is on now. */
      correction: z
        .object({
          kind: z.enum(correctionKinds),
          /** False: the money is on no order now, and what is shown is the first one. */
          onOrder: z.boolean(),
          /** The order it was written down for at first. */
          firstOrder: z.string(),
          at: time,
          by: z.string(),
        })
        .nullable(),
      canCorrect: z.enum(correctionRights),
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

// ---------- Correcting a payment ----------

export const receiptParamsSchema = z.object({ id: z.uuid() });
export type ReceiptParams = z.infer<typeof receiptParamsSchema>;

const orderNumberSchema = z.string().regex(/^AC-[1-9]\d{0,14}$/);
const moved = z.literal("moved" satisfies CorrectionKind);
const neverCame = z.literal("neverCame" satisfies CorrectionKind);

/**
 * Body of POST /staff/receipts/:id/corrections/preview. "moved" is for real money that was written
 * down for the wrong order. Without `toOrder` it waits until its real buyer is known.
 */
export const correctionPreviewRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: moved, toOrder: orderNumberSchema.nullable() }),
  z.strictObject({ kind: neverCame }),
]);
export type CorrectionPreviewRequest = z.infer<typeof correctionPreviewRequestSchema>;

/** What will happen. What is not allowed is refused here already, with the same code. */
export const correctionPreviewSchema = z.object({
  /** The order that loses the money. Empty: it is on none now. */
  from: z
    .object({
      orderNumber: z.string(),
      student: buyerSchema,
      /** `staysOpen`: this student has the course in another way too. */
      courses: z.array(orderedCourseSchema.extend({ staysOpen: z.boolean() })),
    })
    .nullable(),
  /** The order that gets it. */
  to: z
    .object({
      orderNumber: z.string(),
      student: buyerSchema,
      courses: z.array(orderedCourseSchema),
      totalTaka: z.int(),
      /** What this student sent and nobody has checked yet. It is confirmed too. */
      proof: z
        .object({ transactionId: z.string().nullable(), sender: z.string().nullable() })
        .nullable(),
    })
    .nullable(),
  /** What is left on no order. */
  leftTaka: z.int(),
});
export type CorrectionPreview = z.infer<typeof correctionPreviewSchema>;

const seenAndChecked = {
  /** The order the page showed the money on. When that is no longer true, nothing is done. */
  fromOrder: orderNumberSchema.nullable(),
  /** What was looked at to be sure. Only for the staff. */
  checked: plainText(3, 500),
};

/** Body of POST /staff/receipts/:id/corrections. */
export const correctionRequestSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: moved, toOrder: orderNumberSchema.nullable(), ...seenAndChecked }),
  z.strictObject({ kind: neverCame, ...seenAndChecked }),
]);
export type CorrectionRequest = z.infer<typeof correctionRequestSchema>;
