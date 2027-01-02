import { createDatabase } from "@academic-classes/db";
import { and, eq, or, sql } from "drizzle-orm";
import { writeAudit } from "../infrastructure/audit.js";
import { stuckIn } from "../infrastructure/outbox.js";
import { outboxes } from "../worker/outboxes.js";

// For when someone paid and the course does not open. Events that failed too often or wait too long,
// and trying one that was put aside again after the reason is gone:
//   pnpm --filter api stuck-events
//   pnpm --filter api stuck-events <id>

const [id] = process.argv.slice(2);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const { db, close } = createDatabase({ url, onIdleError: () => {} });
try {
  if (id) await replay(id);
  else await list();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await close();
}

async function list() {
  let found = 0;
  for (const { module, table } of outboxes) {
    const { putAside, late } = stuckIn(table);
    const events = await db.select().from(table).where(or(putAside, late)).orderBy(table.createdAt);
    found += events.length;
    for (const { id, type, subjectId, createdAt, status, tries, lastError } of events) {
      const state = status === "pending" ? `Still waiting, tried ${tries} times. ` : "";
      console.log(
        `${id}  ${module} ${type} of ${subjectId}, ${createdAt.toISOString()}\n  ${state}${lastError ?? ""}`,
      );
    }
  }
  if (found === 0) console.log("No event is stuck.");
}

async function replay(eventId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) throw new Error(`Not the id of an event: ${eventId}`);
  for (const { module, table } of outboxes) {
    const type = await db.transaction(async (tx) => {
      const [event] = await tx
        .update(table)
        .set({ status: "pending", tries: 0, nextTryAt: sql`now()` })
        .where(and(eq(table.id, eventId), eq(table.status, "quarantined")))
        .returning({ type: table.type });
      if (!event) return undefined;
      await writeAudit(tx, {
        actorId: null,
        action: "event.replayed",
        target: { type: "event", id: eventId },
        details: { module, type: event.type },
      });
      return event.type;
    });
    if (type) return console.log(`${type} will be tried again within seconds.`);
  }
  throw new Error("No event that was put aside has this id.");
}
