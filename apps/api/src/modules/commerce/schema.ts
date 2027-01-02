import { correctionKinds } from "@academic-classes/contracts/events";
import { paymentKinds, paymentProviders, rejectCodes } from "@academic-classes/contracts/commerce";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  integer,
  pgSchema,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { outboxTable } from "../../infrastructure/outbox.js";

// Only for queries, so only the tables and columns that the code uses. The tables themselves, with
// all their rules, are in migrations/commerce.

export const commerce = pgSchema("commerce");

const id = () => uuid().primaryKey().default(sql`uuidv7()`);
const time = (name: string) => timestamp(name, { withTimezone: true });
const operationId = () => uuid("operation_id").notNull();

/** One press of a button. See operation.ts. */
export const operations = commerce.table("operations", {
  /** The Idempotency-Key. */
  id: uuid().primaryKey(),
  kind: text().notNull(),
  /** Empty: the Worker. */
  actorId: uuid("actor_id"),
  fingerprint: text().notNull(),
  reason: text(),
  at: time("at").notNull().defaultNow(),
});

/** Always exactly one row. */
export const settings = commerce.table("settings", {
  id: boolean().primaryKey().default(true),
  priceDays: smallint("price_days").notNull(),
  proofExtraDays: smallint("proof_extra_days").notNull(),
  resubmitDays: smallint("resubmit_days").notNull(),
  lateClaimDays: smallint("late_claim_days").notNull(),
  openOrderLimit: smallint("open_order_limit").notNull(),
});

/** A number of ours. It never changes: another number is another row. */
export const channelVersions = commerce.table("channel_versions", {
  id: id(),
  provider: text({ enum: paymentProviders }).notNull(),
  number: text().notNull(),
  kind: text({ enum: paymentKinds }).notNull(),
  operationId: operationId(),
});
export const channelStatus = commerce.table("channel_status", {
  channelVersionId: uuid("channel_version_id").primaryKey(),
  /** active: students see it. watched: money can still come to it. */
  status: text({ enum: ["active", "watched", "closed"] }).notNull(),
  version: integer().notNull().default(1),
});

export const cartItems = commerce.table(
  "cart_items",
  {
    studentId: uuid("student_id").notNull(),
    courseId: uuid("course_id").notNull(),
    addedAt: time("added_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.studentId, table.courseId] })],
);

export const orders = commerce.table("orders", {
  id: id(),
  /** People read it as AC-1001. */
  no: bigint({ mode: "number" }).notNull().generatedAlwaysAsIdentity(),
  studentId: uuid("student_id").notNull(),
  priceEndsAt: time("price_ends_at").notNull(),
  proofEndsAt: time("proof_ends_at").notNull(),
  lateClaimEndsAt: time("late_claim_ends_at").notNull(),
  resubmitDays: smallint("resubmit_days").notNull(),
  operationId: operationId(),
  createdAt: time("created_at").notNull().defaultNow(),
});
export const orderItems = commerce.table("order_items", {
  id: id(),
  orderId: uuid("order_id").notNull(),
  courseId: uuid("course_id").notNull(),
  priceTaka: integer("price_taka").notNull(),
  endsOn: date("ends_on"),
  afterEnd: text("after_end", { enum: ["always", "untilDate", "none"] }),
  visibleUntil: date("visible_until"),
});
/** Written by the database itself. */
export const orderState = commerce.table("order_state", {
  orderId: uuid("order_id").primaryKey(),
  status: text({ enum: ["open", "settled", "reversed"] }).notNull(),
});
/** Which numbers a student saw, in case one of them is changed. */
export const orderInstructions = commerce.table(
  "order_instructions",
  {
    orderId: uuid("order_id").notNull(),
    channelVersionId: uuid("channel_version_id").notNull(),
    shownAt: time("shown_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.channelVersionId] })],
);

/** "I sent the money", with what is needed to find it. */
export const paymentAttempts = commerce.table("payment_attempts", {
  id: id(),
  orderId: uuid("order_id").notNull(),
  channelVersionId: uuid("channel_version_id"),
  claimedTxn: text("claimed_txn"),
  hasContact: boolean("has_contact").notNull(),
  operationId: operationId(),
  at: time("at").notNull().defaultNow(),
});
/** Personal data, kept apart so it can be deleted. */
export const attemptContacts = commerce.table("attempt_contacts", {
  attemptId: uuid("attempt_id").primaryKey(),
  /** The whole number, or only its last digits. */
  senderPhone: text("sender_phone").notNull(),
});
export const attemptDecisions = commerce.table("attempt_decisions", {
  attemptId: uuid("attempt_id").primaryKey(),
  verdict: text({ enum: ["confirmed", "rejected"] }).notNull(),
  rejectCode: text("reject_code", { enum: rejectCodes }),
  operationId: operationId(),
});
/** Written by the database itself. */
export const attemptState = commerce.table("attempt_state", {
  attemptId: uuid("attempt_id").primaryKey(),
  orderId: uuid("order_id").notNull(),
  status: text({ enum: ["awaiting", "confirmed", "rejected"] }).notNull(),
});

/** Money that came to one of our numbers. */
export const receipts = commerce.table("receipts", {
  id: id(),
  orderId: uuid("order_id"),
  attemptId: uuid("attempt_id"),
  provider: text({ enum: paymentProviders }).notNull(),
  channelVersionId: uuid("channel_version_id").notNull(),
  amountTaka: integer("amount_taka").notNull(),
  /** As the provider writes it. */
  txnRaw: text("txn_raw").notNull(),
  /** The same, for comparing. See transaction-id.ts. */
  txnKey: text("txn_key").notNull(),
  keyVersion: smallint("key_version").notNull(),
  providerTime: time("provider_time").notNull(),
  seenIn: text("seen_in", { enum: ["providerApp", "statement"] }).notNull(),
  operationId: operationId(),
});
/** Money of a receipt that pays for a course. */
export const allocations = commerce.table("allocations", {
  id: id(),
  receiptId: uuid("receipt_id").notNull(),
  orderItemId: uuid("order_item_id").notNull(),
  amountTaka: integer("amount_taka").notNull(),
  operationId: operationId(),
});
/** The staff found that a payment was wrong. Nothing is changed: these rows say what is true. */
export const corrections = commerce.table("corrections", {
  id: id(),
  receiptId: uuid("receipt_id").notNull(),
  kind: text({ enum: correctionKinds }).notNull(),
  evidenceRef: text("evidence_ref").notNull(),
  operationId: operationId(),
});
/** This money does not pay for that course any more. */
export const reversals = commerce.table("reversals", {
  allocationId: uuid("allocation_id").primaryKey(),
  receiptId: uuid("receipt_id").notNull(),
  correctionId: uuid("correction_id").notNull(),
});
/** There is no such money. Its Transaction ID is free again. */
export const voids = commerce.table("voids", {
  receiptId: uuid("receipt_id").primaryKey(),
  correctionId: uuid("correction_id").notNull(),
});
/** Written by the database itself: where the money of a receipt is now. */
export const receiptState = commerce.table("receipt_state", {
  receiptId: uuid("receipt_id").primaryKey(),
  /** On no order. */
  unplacedTaka: integer("u").notNull(),
  /** Pays for courses. */
  placedTaka: integer("f").notNull(),
  voided: boolean().notNull(),
  neverCame: boolean("never_came").notNull(),
  investigating: boolean().notNull(),
  provenTaka: integer("proven_taka"),
});
/** Written by the database itself. Every Transaction ID that is in use. */
export const incomingIds = commerce.table("incoming_ids", {
  provider: text({ enum: paymentProviders }).notNull(),
  txnKey: text("txn_key").notNull(),
  receiptId: uuid("receipt_id"),
});

/** What the Worker has to do. Saved together with what it is about. */
export const outbox = outboxTable(commerce, [
  "PaymentConfirmed",
  "PaymentProofRejected",
  "ItemAccessRevocationRequested",
]);
