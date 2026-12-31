import type { Database, LocalizedText } from "@academic-classes/db";
import { Global, Injectable, Module } from "@nestjs/common";
import type { AuditTarget } from "./audit.js";

type Lookup = (db: Pick<Database, "select">, ids: string[]) => Promise<Map<string, LocalizedText>>;
export type NamedThing = { type: AuditTarget; id: string };

const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);

/**
 * The audit log keeps only ids. Each module says here how to find the names of its own things, so
 * whoever shows the log needs no other module and reads no other module's tables.
 */
@Injectable()
export class AuditNames {
  private readonly lookups = new Map<AuditTarget, Lookup>();

  add(type: AuditTarget, lookup: Lookup) {
    this.lookups.set(type, lookup);
  }

  /** Things without a name are not in the answer. */
  async find(db: Pick<Database, "select">, things: NamedThing[]) {
    const found = await Promise.all(
      [...this.lookups].map(([type, lookup]) => {
        const ids = things.filter((thing) => thing.type === type && isId(thing.id));
        return ids.length > 0 ? lookup(db, [...new Set(ids.map(({ id }) => id))]) : new Map();
      }),
    );
    return Object.fromEntries(found.flatMap((names) => [...names])) as Record<string, LocalizedText>;
  }
}

@Global()
@Module({ providers: [AuditNames], exports: [AuditNames] })
export class AuditNamesModule {}
