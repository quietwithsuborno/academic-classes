import { isDeepStrictEqual } from "node:util";
import type { SiteDraft, SiteDrafts, SiteTab } from "@academic-classes/contracts/site";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { FileStore, releaseFile, useFile } from "../files/index.js";
import { authorize } from "../identity/index.js";
import { drafts } from "./schema.js";
import { imagesIn, siteTabRules } from "./site-tabs.js";

/** The site's own text. A change waits as a draft until someone puts it on the site. */
@Injectable()
export class SiteDraftAdmin {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  /** One transaction that sees one moment, so the version always belongs to the text. */
  read<Key extends SiteTab>(key: Key): Promise<SiteDraft<SiteDrafts[Key]>> {
    return this.db.transaction(
      async (tx) => {
        const rules = siteTabRules[key];
        const [row] = await tx.select().from(drafts).where(eq(drafts.key, key));
        const live = await rules.read(tx);
        const draft = row?.value ? rules.saved.parse(row.value) : null;
        const ids = [...imagesIn(live).keys(), ...imagesIn(draft).keys()];
        const images = [...(await this.fileStore.views(tx, ids)).values()];
        return { version: row?.version ?? 0, live, draft, images };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async save<Key extends SiteTab>(
    actorId: string,
    key: Key,
    version: number,
    next: SiteDrafts[Key],
  ) {
    await this.change(actorId, key, version, async (tx, live, draft) => {
      if (isDeepStrictEqual(draft ?? live, next)) return undefined;
      await this.useImages(tx, actorId, live, draft, next);
      // Written back to what the site shows already: then nothing waits.
      return isDeepStrictEqual(live, next) ? null : next;
    });
  }

  /** Throws the waiting changes away. */
  async reset(actorId: string, key: SiteTab, version: number) {
    await this.change(actorId, key, version, async (tx, live, draft) => {
      if (!draft) return undefined;
      await this.useImages(tx, actorId, live, draft, live);
      return null;
    });
  }

  /** Puts the waiting changes on the site. */
  async apply<Key extends SiteTab>(actorId: string, key: Key, version: number) {
    await this.change(actorId, key, version, async (tx, live, draft) => {
      if (!draft) return undefined;
      const rules = siteTabRules[key];
      const next = rules.finish(draft);
      if (!isDeepStrictEqual(live, next)) await rules.write(tx, actorId, live, next);
      const shown = imagesIn(next);
      for (const id of imagesIn(live).keys()) if (!shown.has(id)) await releaseFile(tx, id);
      return null;
    });
  }

  /**
   * `run` returns what waits from now on, or undefined when nothing changed. The lock on the row
   * makes all changes to one tab wait for each other, also those of what is on the site.
   */
  private change<Key extends SiteTab>(
    actorId: string,
    key: Key,
    version: number,
    run: (
      tx: Transaction,
      live: SiteDrafts[Key],
      draft: SiteDrafts[Key] | null,
    ) => Promise<SiteDrafts[Key] | null | undefined>,
  ) {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "site.edit");
      await tx
        .insert(drafts)
        .values({ key, value: null, updatedBy: actorId, version: 0 })
        .onConflictDoNothing();
      const [row] = await tx.select().from(drafts).where(eq(drafts.key, key)).for("update");
      if (row?.version !== version) throw new ApiError("VERSION_CONFLICT");
      const rules = siteTabRules[key];
      const draft = row.value ? rules.saved.parse(row.value) : null;
      const value = await run(tx, await rules.read(tx), draft);
      if (value === undefined) return;
      await tx
        .update(drafts)
        .set({ value, updatedBy: actorId, version: version + 1 })
        .where(eq(drafts.key, key));
    });
  }

  /** Images that wait count as used at once, or they would be cleaned up while they wait. */
  private async useImages(
    tx: Transaction,
    actorId: string,
    live: object,
    draft: object | null,
    next: object,
  ) {
    const [shown, waiting, wanted] = [imagesIn(live), imagesIn(draft), imagesIn(next)];
    for (const [id, place] of wanted)
      if (!shown.has(id) && !waiting.has(id)) await useFile(tx, actorId, "banner", id, place);
    for (const id of waiting.keys())
      if (!shown.has(id) && !wanted.has(id)) await releaseFile(tx, id);
  }
}
