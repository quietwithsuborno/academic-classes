import { z } from "zod";
import { localizedTextSchema, plainText } from "./text.ts";

// Buying a course: the student sends the money by phone, and then tells us how to find it.

const time = z.iso.datetime();

export const paymentProviders = ["bkash", "nagad", "rocket"] as const;
export const paymentProviderSchema = z.enum(paymentProviders);
export type PaymentProvider = z.infer<typeof paymentProviderSchema>;

/** Which button of the provider's app the student needs. */
export const paymentKinds = ["sendMoney", "payment"] as const;
export type PaymentKind = (typeof paymentKinds)[number];

/** Bangla digits become English ones. Spaces and dashes go away. */
const digits = z.string().transform((value) =>
  value
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - "০".charCodeAt(0)))
    .replace(/[\s-]/g, ""),
);
/** A phone number, also when it is written with +88 in front. */
const phone = digits.transform((value) => value.replace(/^\+?88(?=01)/, ""));

// ---------- Our own numbers ----------

const paymentNumberSchema = z.object({
  id: z.uuid(),
  provider: paymentProviderSchema,
  number: z.string(),
  kind: z.enum(paymentKinds),
});
export type PaymentNumber = z.infer<typeof paymentNumberSchema>;

/** Answer of GET and PUT /staff/payment-numbers. At most one for each provider: the one students see. */
export const paymentNumbersSchema = z.object({ numbers: z.array(paymentNumberSchema) });
export type PaymentNumbers = z.infer<typeof paymentNumbersSchema>;

export const paymentNumberParamsSchema = z.object({ provider: paymentProviderSchema });
export type PaymentNumberParams = z.infer<typeof paymentNumberParamsSchema>;

/** Body of PUT /staff/payment-numbers/:provider. Students see the new number at once. */
export const paymentNumberRequestSchema = z.strictObject({
  /** Id of the number the page shows now, empty when there is none. Another one by now: refused. */
  from: z.uuid().nullable(),
  /** Empty: this provider is not used any more. */
  to: z
    .strictObject({
      // A Rocket account has one digit more than the phone number it belongs to.
      number: phone.pipe(z.string().regex(/^01[3-9]\d{8,9}$/)),
      kind: z.enum(paymentKinds),
    })
    .nullable(),
});
export type PaymentNumberRequest = z.infer<typeof paymentNumberRequestSchema>;

// ---------- Cart ----------

export const cartParamsSchema = z.object({ courseId: z.uuid() });
export type CartParams = z.infer<typeof cartParamsSchema>;

/** Answer of every /me/cart route, in the order of adding. A course this person has is left out. */
export const cartSchema = z.object({
  courses: z.array(
    z.object({
      courseId: z.uuid(),
      slug: z.string(),
      title: localizedTextSchema,
      /** The price now. Empty when the course cannot be bought. */
      priceTaka: z.int().nullable(),
      canBuy: z.boolean(),
    }),
  ),
  /** False while there is no number to send money to. */
  buyingOpen: z.boolean(),
});
export type Cart = z.infer<typeof cartSchema>;

// ---------- Orders ----------

/** Body of POST /me/orders. */
export const newOrderSchema = z.strictObject({
  courses: z
    .array(
      z.strictObject({
        courseId: z.uuid(),
        /** The price this person saw. Only compared: the order takes the price of the server. */
        priceTaka: z.int().positive(),
      }),
    )
    .min(1)
    .max(20)
    .refine((courses) => new Set(courses.map(({ courseId }) => courseId)).size === courses.length),
});
export type NewOrder = z.infer<typeof newOrderSchema>;

export const orderParamsSchema = z.object({ id: z.uuid() });
export type OrderParams = z.infer<typeof orderParamsSchema>;

/** Query of GET /me/orders. */
export const orderListQuerySchema = z.object({
  /** The id of the last order already shown, to get the older ones. */
  after: z.uuid().optional(),
});
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

export const orderStatuses = [
  /** Waits for the student to say how the money was sent. */
  "needsProof",
  /** The staff are looking for the money. */
  "reviewing",
  /** They did not find it, or not all of it. The student can still answer. */
  "rejected",
  /** No proof came in time, so it takes none any more. */
  "expired",
  /** Paid, and the courses open within seconds. */
  "activating",
  "paid",
  /** It was paid, but that turned out to be a mistake. */
  "cancelled",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const rejectCodes = ["notFound", "underpaid", "alreadyOwned", "other"] as const;

export const orderSchema = z.object({
  id: z.uuid(),
  /** What people read out, for example "AC-1025". */
  number: z.string(),
  status: z.enum(orderStatuses),
  createdAt: time,
  /** Until then the price holds, and the numbers to pay to can be asked for. */
  priceEndsAt: time,
  /** Until then it takes proof. Moves when a proof is rejected, so there is time to answer. */
  proofEndsAt: time,
  totalTaka: z.int(),
  items: z.array(
    z.object({
      courseId: z.uuid(),
      slug: z.string(),
      title: localizedTextSchema,
      /** What was agreed when the order was made. */
      priceTaka: z.int(),
    }),
  ),
  /** The numbers this student was shown, maybe not ours any more. Only for saying where it went. */
  shownNumbers: z.array(paymentNumberSchema),
  /** The last one. */
  proof: z
    .object({
      sentAt: time,
      transactionId: z.string().nullable(),
      /** The phone number the money came from, or only its last digits. */
      sender: z.string().nullable(),
      rejection: z
        .object({
          code: z.enum(rejectCodes),
          /** Written by the staff for this student. */
          reason: z.string().nullable(),
          /** The money that did come, when there was some. */
          receivedTaka: z.int().nullable(),
        })
        .nullable(),
    })
    .nullable(),
});
export type Order = z.infer<typeof orderSchema>;

/** Newest first. */
export const orderListSchema = z.object({ orders: z.array(orderSchema), more: z.boolean() });
export type OrderList = z.infer<typeof orderListSchema>;

/** Answer of POST /me/orders/:id/instructions: where to send the money now. */
export const paymentInstructionsSchema = z.object({
  totalTaka: z.int(),
  numbers: z.array(paymentNumberSchema).min(1),
});
export type PaymentInstructions = z.infer<typeof paymentInstructionsSchema>;

/** Body of POST /me/orders/:id/proof. At least one of the first three. */
export const proofRequestSchema = z
  .strictObject({
    /** As the student reads it. No provider says how long one is, so the length is not checked. */
    transactionId: plainText(1, 64)
      .refine((value) => /[\p{L}\p{N}]/u.test(value))
      .optional(),
    senderPhone: phone.pipe(z.string().regex(/^01[3-9]\d{8}$/)).optional(),
    /** Of the phone number. Not needed when the whole number is here. */
    lastDigits: digits.pipe(z.string().regex(/^\d{3,4}$/)).optional(),
    /** Which of the shown numbers the money went to. */
    numberId: z.uuid().optional(),
  })
  .refine(({ transactionId, senderPhone, lastDigits }) => transactionId ?? senderPhone ?? lastDigits);
export type ProofRequest = z.infer<typeof proofRequestSchema>;
