import type {
  PaymentNumberRequest,
  PaymentNumbers,
  PaymentProvider,
} from "@academic-classes/contracts/commerce";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { authorizeSuperAdmin } from "../identity/index.js";
import { NothingToDo, runOperation, takeTurns } from "./operation.js";
import { channelStatus, channelVersions } from "./schema.js";

/** The numbers students send money to now. */
export function activeNumbers(db: Pick<Database, "select">) {
  return db
    .select({
      id: channelVersions.id,
      provider: channelVersions.provider,
      number: channelVersions.number,
      kind: channelVersions.kind,
    })
    .from(channelVersions)
    .innerJoin(channelStatus, eq(channelStatus.channelVersionId, channelVersions.id))
    .where(eq(channelStatus.status, "active"))
    .orderBy(channelVersions.provider);
}

/** Enough to recognise a number, not enough to use it. */
const masked = (number: string | undefined) => (number ? `…${number.slice(-3)}` : null);

@Injectable()
export class PaymentNumberAdmin {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(): Promise<PaymentNumbers> {
    return { numbers: await activeNumbers(this.db) };
  }

  /**
   * Puts another number in the place of the one that students see. The old one stays: someone may
   * have sent money to it a minute ago.
   */
  async change(
    actorId: string,
    key: string,
    provider: PaymentProvider,
    { from, to }: PaymentNumberRequest,
  ) {
    if (to?.number.length === 12 && provider !== "rocket") throw ApiError.invalid("to.number");
    const operation = {
      key,
      kind: "paymentNumber.change",
      actorId,
      asked: { provider, from, to },
    } as const;
    await runOperation(this.db, operation, {
      authorize: (tx) => authorizeSuperAdmin(tx, actorId),
      again: () => Promise.resolve(),
      work: async (tx) => {
        await takeTurns(tx, `paymentNumber:${provider}`);
        const now = (await activeNumbers(tx)).find((number) => number.provider === provider);
        if ((now?.id ?? null) !== from) throw new ApiError("VERSION_CONFLICT");
        if (now?.number === to?.number && now?.kind === to?.kind) throw new NothingToDo(undefined);

        const setStatus = (id: string, status: "active" | "watched") =>
          tx
            .insert(channelStatus)
            .values({ channelVersionId: id, status })
            .onConflictDoUpdate({
              target: channelStatus.channelVersionId,
              set: { status, version: sql`${channelStatus.version} + 1` },
            });
        if (now) await setStatus(now.id, "watched");
        if (to) {
          // One that was used before comes back as itself, so the staff never see it twice.
          const [known] = await tx
            .select({ id: channelVersions.id })
            .from(channelVersions)
            .where(
              and(
                eq(channelVersions.provider, provider),
                eq(channelVersions.number, to.number),
                eq(channelVersions.kind, to.kind),
              ),
            );
          const [added] = known
            ? [known]
            : await tx
                .insert(channelVersions)
                .values({ provider, ...to, operationId: key })
                .returning({ id: channelVersions.id });
          if (added) await setStatus(added.id, "active");
        }
        await writeAudit(tx, {
          actorId,
          action: "paymentNumber.changed",
          target: { type: "paymentNumber", id: provider },
          details: {
            from: now ? { number: masked(now.number), kind: now.kind } : null,
            to: to ? { number: masked(to.number), kind: to.kind } : null,
          },
        });
      },
    });
  }
}
