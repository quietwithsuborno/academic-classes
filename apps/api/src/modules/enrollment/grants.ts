import {
  courseAccessGrantedSchema,
  courseAccessRevokedSchema,
  type ItemAccessRevocationRequested,
  type PaymentConfirmed,
} from "@academic-classes/contracts/events";
import type { Database, Transaction } from "@academic-classes/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { writeEvent } from "../../infrastructure/outbox.js";
import { accessTo, inItsTime } from "./course-access.js";
import { enrollments, grants, outbox } from "./schema.js";

// The only two ways to get a course, and the one to lose it. Doing any of them twice changes nothing.

type Terms = Pick<typeof grants.$inferInsert, "endsOn" | "afterEnd" | "visibleUntil">;

/**
 * Opens every course of a paid order. One by one, so trouble with one course does not hold back the
 * others. It still fails in the end, and the Worker tries again: what is open already stays as it is.
 */
export async function grantPurchase(db: Database, { studentId, items }: PaymentConfirmed) {
  const failures: unknown[] = [];
  for (const { orderItemId, courseId, ...terms } of items) {
    const opening = db.transaction(async (tx) => {
      const enrollmentId = await enroll(tx, studentId, courseId);
      const [grant] = await tx
        .insert(grants)
        .values({ enrollmentId, source: "purchase", orderItemId, ...terms })
        .onConflictDoNothing({ target: grants.orderItemId })
        .returning({ id: grants.id });
      // Empty: it was opened before, and the student was told then.
      if (!grant) return;
      await writeEvent(tx, outbox, {
        type: "CourseAccessGranted",
        subjectId: grant.id,
        payload: courseAccessGrantedSchema.parse({ grantId: grant.id, studentId, courseId }),
      });
    });
    await opening.catch((error: unknown) => failures.push(error));
  }
  // The first one says enough. The others show up once it is solved.
  if (failures.length > 0) throw failures[0];
}

/**
 * Takes back what was bought with this order item. What the student has in another way stays. They
 * are told only when a course that was open is now closed.
 */
export async function revokePurchase(
  db: Database,
  { orderItemId, studentId, courseId, reason, opensAgain }: ItemAccessRevocationRequested,
) {
  await db.transaction(async (tx) => {
    const enrollmentId = await enroll(tx, studentId, courseId);
    // One by one for the same course. Otherwise two at the same moment each see the other still
    // open, and nobody tells the student.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`enrollment.${enrollmentId}`}, 0))`);
    const revoked = { revokedAt: sql`now()`, revokeReason: reason };
    // First this row, then the update. The other way round, a grant that is being saved at this
    // moment is seen by neither, and the course stays open. The row also keeps a late one out.
    await tx
      .insert(grants)
      .values({ enrollmentId, source: "purchase", orderItemId, wasActive: false, ...revoked })
      .onConflictDoNothing({ target: grants.orderItemId });
    const [closed] = await tx
      .update(grants)
      .set(revoked)
      .where(and(eq(grants.orderItemId, orderItemId), isNull(grants.revokedAt)))
      .returning({ id: grants.id, wasOpen: inItsTime });
    // Empty: it was never opened, or it was taken back before.
    if (!closed?.wasOpen || opensAgain) return;
    if ((await accessTo(tx, studentId, [courseId])).has(courseId)) return;
    await writeEvent(tx, outbox, {
      type: "CourseAccessRevoked",
      subjectId: closed.id,
      payload: courseAccessRevokedSchema.parse({ grantId: closed.id, studentId, courseId }),
    });
  });
}

/** For a course that costs nothing. The caller has checked that it does. */
export async function grantFree(
  tx: Transaction,
  studentId: string,
  courseId: string,
  terms: Terms,
) {
  const enrollmentId = await enroll(tx, studentId, courseId);
  await tx
    .insert(grants)
    .values({ enrollmentId, source: "free", ...terms })
    .onConflictDoNothing({ target: grants.enrollmentId, where: sql`source = 'free'` });
}

/** Whether they are new here or not. */
async function enroll(tx: Transaction, studentId: string, courseId: string): Promise<string> {
  await tx.insert(enrollments).values({ studentId, courseId }).onConflictDoNothing();
  const [row] = await tx
    .select({ id: enrollments.id })
    .from(enrollments)
    .where(and(eq(enrollments.studentId, studentId), eq(enrollments.courseId, courseId)));
  if (!row) throw new Error("The enrollment was not saved");
  return row.id;
}
