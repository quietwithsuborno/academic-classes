import { paymentConfirmedSchema } from "@academic-classes/contracts/events";
import type { Transaction } from "@academic-classes/db";
import { sql } from "drizzle-orm";
import { writeEvent } from "../../infrastructure/outbox.js";
import { allocations, type orderItems, outbox } from "./schema.js";

export type OrderToPay = {
  id: string;
  studentId: string;
  items: (typeof orderItems.$inferSelect)[];
};

/**
 * Pays every course of the order with this receipt, and tells the Worker to open them. What is left
 * of the money stays on the receipt. Both are locked already.
 */
export async function settle(tx: Transaction, key: string, order: OrderToPay, receiptId: string) {
  await tx.insert(allocations).values(
    order.items.map(({ id, priceTaka }) => ({
      receiptId,
      orderItemId: id,
      amountTaka: priceTaka,
      operationId: key,
    })),
  );
  await deriveStatus(tx, order.id);
  await writeEvent(tx, outbox, {
    type: "PaymentConfirmed",
    subjectId: order.id,
    payload: paymentConfirmedSchema.parse({
      orderId: order.id,
      studentId: order.studentId,
      items: order.items.map(({ id, courseId, endsOn, afterEnd, visibleUntil }) => ({
        orderItemId: id,
        courseId,
        endsOn,
        afterEnd,
        visibleUntil,
      })),
    }),
  });
}

/** The database works out whether the order is paid now. */
export async function deriveStatus(tx: Transaction, orderId: string) {
  await tx.execute(sql`select commerce.derive_status(${sql.param([orderId])}::uuid[])`);
}
