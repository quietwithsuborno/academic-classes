import type { MentorSubjects, NewMentorSubject } from "@academic-classes/contracts/site";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { count, eq, getTableColumns, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { brokenRule } from "../../infrastructure/broken-rule.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { authorize } from "../identity/index.js";
import { saveOrder } from "./order.js";
import { mentors, mentorSubjects } from "./schema.js";

/** The subjects to pick a mentor by. They change at once: without a mentor nobody sees them. */
@Injectable()
export class MentorSubjectAdmin {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(): Promise<MentorSubjects> {
    const subjects = await this.db
      .select({ ...getTableColumns(mentorSubjects), mentors: count(mentors.id) })
      .from(mentorSubjects)
      .leftJoin(mentors, eq(mentors.mentorSubjectId, mentorSubjects.id))
      .groupBy(mentorSubjects.id)
      .orderBy(mentorSubjects.position, mentorSubjects.id);
    return { subjects };
  }

  async create(actorId: string, request: NewMentorSubject) {
    try {
      await this.change(actorId, async (tx) => {
        await tx
          .insert(mentorSubjects)
          .values({ ...request, position: sql`(select count(*) from ${mentorSubjects})` });
        return { added: request };
      });
    } catch (error) {
      if (brokenRule(error) === "mentor_subjects_slug_key") throw new ApiError("SLUG_TAKEN");
      throw error;
    }
  }

  async order(actorId: string, ids: string[]) {
    await this.change(actorId, async (tx) => {
      await saveOrder(tx, mentorSubjects, ids);
      return { order: ids };
    });
  }

  /** Only one that no mentor has, hidden mentors too. */
  async remove(actorId: string, id: string) {
    await this.change(actorId, async (tx) => {
      // Waits for someone who is giving it to a mentor right now, and then sees that mentor.
      const [subject] = await tx
        .select()
        .from(mentorSubjects)
        .where(eq(mentorSubjects.id, id))
        .for("update");
      if (!subject) throw new ApiError("NOT_FOUND");
      const [used] = await tx
        .select({ id: mentors.id })
        .from(mentors)
        .where(eq(mentors.mentorSubjectId, id))
        .limit(1);
      if (used) throw new ApiError("IN_USE");
      await tx.delete(mentorSubjects).where(eq(mentorSubjects.id, id));
      return { removed: { slug: subject.slug, name: subject.name } };
    });
  }

  /** `run` returns what the audit log says about it. */
  private change(actorId: string, run: (tx: Transaction) => Promise<Record<string, unknown>>) {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "site.edit");
      const details = await run(tx);
      await writeAudit(tx, {
        actorId,
        action: "mentor.changed",
        target: { type: "site", id: "mentorSubjects" },
        details,
      });
    });
  }
}
