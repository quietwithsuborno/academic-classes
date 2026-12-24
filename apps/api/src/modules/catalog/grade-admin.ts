import { isDeepStrictEqual } from "node:util";
import {
  type GradeContent,
  gradeContentSchema,
  type GradeDraft,
  type GradeDraftRequest,
  gradeDraftSchema,
  type GradeList,
  type GradeVersions,
  type NewGradeRequest,
} from "@academic-classes/contracts/catalog";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { brokenRule } from "../../infrastructure/broken-rule.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { FileStore, releaseFile, useWaitingFile } from "../files/index.js";
import { authorize } from "../identity/index.js";
import { gradeDrafts, grades } from "./schema.js";

const contentOf = (grade: typeof grades.$inferSelect): GradeContent => ({
  name: grade.name,
  description: grade.description,
  institution: grade.institution,
  hasGroups: grade.hasGroups,
  isHidden: grade.isHidden,
  iconFileId: grade.iconFileId,
});

/** The classes as the site shows them. A change waits as a draft until someone applies it. */
@Injectable()
export class GradeAdmin {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
    private readonly fileStore: FileStore,
  ) {}

  async list(): Promise<GradeList> {
    const rows = await this.db
      .select()
      .from(grades)
      .leftJoin(gradeDrafts, eq(gradeDrafts.gradeId, grades.id))
      .orderBy(grades.position, grades.id);
    const all = rows.map(({ grades: grade, grade_drafts: draft }) => ({
      ...grade,
      draft: draft?.value ? gradeDraftSchema.parse(draft.value) : null,
      draftVersion: draft?.version ?? 0,
    }));
    const icons = await this.fileStore.views(
      this.db,
      all.flatMap(({ iconFileId, draft }) => [iconFileId, draft?.iconFileId]),
    );
    const icon = (fileId?: string | null) => (fileId && icons.get(fileId)) || null;
    return {
      grades: all.map((grade) => ({
        ...grade,
        icon: icon(grade.iconFileId),
        draftIcon: icon(grade.draft?.iconFileId),
      })),
    };
  }

  async create(actorId: string, request: NewGradeRequest) {
    const { classes } = await this.questionBank.classesAndSubjects();
    if (!classes.some(({ id, archived }) => id === request.qbClassId && !archived)) {
      throw ApiError.invalid("qbClassId");
    }
    try {
      await this.db.transaction(async (tx) => {
        await authorize(tx, actorId, "catalog.manageCourses");
        const [grade] = await tx
          .insert(grades)
          .values({
            ...request,
            isHidden: true,
            position: sql`(select count(*) from ${grades})`,
          })
          .returning({ id: grades.id });
        if (!grade) throw new Error("The class was not saved");
        await writeAudit(tx, {
          actorId,
          action: "grade.created",
          target: { type: "grade", id: grade.id },
          details: request,
        });
      });
    } catch (error) {
      const rule = brokenRule(error);
      if (rule === "grades_slug_key") throw new ApiError("SLUG_TAKEN");
      // One Question Bank class belongs to one class of the site.
      if (rule === "grades_qb_class_id_key") throw new ApiError("IN_USE");
      throw error;
    }
  }

  async saveDraft(actorId: string, id: string, { draftVersion, value }: GradeDraftRequest) {
    await this.change(actorId, id, async (tx, grade) => {
      await this.useIcon(tx, actorId, grade, value.iconFileId);
      await this.writeDraft(tx, actorId, id, draftVersion, value);
    });
  }

  /** Throws the waiting changes away. */
  async reset(actorId: string, id: string, { version, draftVersion }: GradeVersions) {
    await this.change(actorId, id, async (tx, grade) => {
      if (grade.version !== version) throw new ApiError("VERSION_CONFLICT");
      await this.useIcon(tx, actorId, grade, grade.iconFileId);
      await this.writeDraft(tx, actorId, id, draftVersion, null);
    });
  }

  /** Puts the waiting changes on the site. */
  async apply(actorId: string, id: string, { version, draftVersion }: GradeVersions) {
    await this.change(actorId, id, async (tx, grade) => {
      if (grade.version !== version) throw new ApiError("VERSION_CONFLICT");
      const [draft] = await tx.select().from(gradeDrafts).where(eq(gradeDrafts.gradeId, id));
      if (draft?.version !== draftVersion) throw new ApiError("VERSION_CONFLICT");
      if (!draft.value) return;

      const result = gradeContentSchema.safeParse(draft.value);
      if (!result.success) {
        throw ApiError.missing(result.error.issues.map(({ path }) => path.join(".")));
      }
      const from = contentOf(grade);
      const to = result.data;
      await this.writeDraft(tx, actorId, id, draftVersion, null);
      if (isDeepStrictEqual(from, to)) return;
      await tx
        .update(grades)
        .set({ ...to, version: version + 1 })
        .where(eq(grades.id, id));
      if (from.iconFileId && from.iconFileId !== to.iconFileId) {
        await releaseFile(tx, from.iconFileId);
      }
      await writeAudit(tx, {
        actorId,
        action: "grade.changed",
        target: { type: "grade", id },
        details: { from, to },
      });
    });
  }

  /** The icon of the waiting changes. If the version turns out to be old, all of it is undone. */
  private async useIcon(
    tx: Transaction,
    actorId: string,
    grade: typeof grades.$inferSelect,
    next: string | null,
  ) {
    const [draft] = await tx.select().from(gradeDrafts).where(eq(gradeDrafts.gradeId, grade.id));
    const waiting = draft?.value ? gradeDraftSchema.parse(draft.value).iconFileId : null;
    await useWaitingFile(tx, actorId, "gradeIcon", "value.iconFileId", {
      live: grade.iconFileId,
      waiting,
      next,
    });
  }

  /** The lock makes changes to one class wait for each other. */
  private change(
    actorId: string,
    id: string,
    run: (tx: Transaction, grade: typeof grades.$inferSelect) => Promise<void>,
  ) {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "catalog.manageCourses");
      const [grade] = await tx.select().from(grades).where(eq(grades.id, id)).for("update");
      if (!grade) throw new ApiError("NOT_FOUND");
      await run(tx, grade);
    });
  }

  private async writeDraft(
    tx: Transaction,
    updatedBy: string,
    gradeId: string,
    draftVersion: number,
    value: GradeDraft | null,
  ) {
    const written =
      draftVersion === 0
        ? await tx
            .insert(gradeDrafts)
            .values({ gradeId, value, updatedBy })
            .onConflictDoNothing()
            .returning({ version: gradeDrafts.version })
        : await tx
            .update(gradeDrafts)
            .set({ value, updatedBy, version: draftVersion + 1 })
            .where(and(eq(gradeDrafts.gradeId, gradeId), eq(gradeDrafts.version, draftVersion)))
            .returning({ version: gradeDrafts.version });
    if (written.length === 0) throw new ApiError("VERSION_CONFLICT");
  }
}
