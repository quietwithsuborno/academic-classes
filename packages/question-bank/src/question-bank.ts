import {
  type QbActor,
  QbError,
  type QuestionBank,
  type WorkspaceId,
} from "@academic-classes/contracts/question-bank";
import type { AuditAction } from "@academic-classes/contracts/staff";
import { auditLog, type Database, type Transaction } from "@academic-classes/db";
import { and, eq, isNull, sql } from "drizzle-orm";
import { classes, subjects } from "./schema.ts";
import { withWorkspace } from "./workspace.ts";

const tables = { class: classes, subject: subjects };
const actions = {
  class: "qb.classChanged",
  subject: "qb.subjectChanged",
} as const satisfies Record<string, AuditAction>;
type Kind = keyof typeof tables;

/** The Question Bank of one workspace. */
export function createQuestionBank(db: Database, workspaceId: WorkspaceId): QuestionBank {
  /** Runs a change to the list of classes and subjects, for someone who may do that. */
  const change = async <T>({ permissions }: QbActor, run: (tx: Transaction) => Promise<T>) => {
    if (!permissions.has("qb.topics")) throw new QbError("FORBIDDEN");
    try {
      return await withWorkspace(db, workspaceId, run);
    } catch (error) {
      throw isNameTaken(error) ? new QbError("NAME_TAKEN") : error;
    }
  };
  const write = (
    tx: Transaction,
    actor: QbActor,
    kind: Kind,
    id: string,
    details: Record<string, unknown>,
  ) =>
    tx.insert(auditLog).values({
      actorId: actor.userId,
      action: actions[kind],
      targetType: kind === "class" ? "qbClass" : "qbSubject",
      targetId: id,
      details,
    });
  const lock = async (tx: Transaction, kind: Kind, id: string) => {
    const table = tables[kind];
    const [item] = await tx.select().from(table).where(eq(table.id, id)).for("update");
    if (!item) throw new QbError("NOT_FOUND");
    return item;
  };

  return {
    async classesAndSubjects() {
      return withWorkspace(db, workspaceId, async (tx) => {
        const classRows = await tx.select().from(classes).orderBy(classes.position, classes.id);
        const subjectRows = await tx.select().from(subjects).orderBy(subjects.position, subjects.id);
        const toItem = ({ id, name, archivedAt }: (typeof classRows)[number]) => ({
          id,
          name,
          archived: archivedAt !== null,
        });
        return {
          classes: classRows.map((row) => ({
            ...toItem(row),
            subjects: subjectRows.filter(({ classId }) => classId === row.id).map(toItem),
          })),
        };
      });
    },

    addClass: (actor, name) =>
      change(actor, async (tx) => {
        const [row] = await tx
          .insert(classes)
          .values({ workspaceId, name, position: sql`(select count(*) from ${classes})` })
          .returning({ id: classes.id });
        if (!row) throw new Error("The class was not saved");
        await write(tx, actor, "class", row.id, { from: null, to: name });
        return row;
      }),

    addSubject: (actor, { classId, name }) =>
      change(actor, async (tx) => {
        const parent = await lock(tx, "class", classId);
        // Nothing new belongs in an archived class.
        if (parent.archivedAt) throw new QbError("NOT_FOUND");
        const [row] = await tx
          .insert(subjects)
          .values({
            workspaceId,
            classId,
            name,
            position: sql`(select count(*) from ${subjects} where ${eq(subjects.classId, classId)})`,
          })
          .returning({ id: subjects.id });
        if (!row) throw new Error("The subject was not saved");
        await write(tx, actor, "subject", row.id, { classId, from: null, to: name });
        return row;
      }),

    orderSubjects: (actor, { classId, ids }) =>
      change(actor, async (tx) => {
        // Adding a subject takes the same lock, so none can come in between.
        await lock(tx, "class", classId);
        const own = await tx
          .select({ id: subjects.id })
          .from(subjects)
          .where(eq(subjects.classId, classId));
        const given = new Set(ids);
        if (own.length !== given.size || !own.every(({ id }) => given.has(id))) {
          throw new QbError("VERSION_CONFLICT");
        }
        for (const [position, id] of ids.entries()) {
          await tx.update(subjects).set({ position }).where(eq(subjects.id, id));
        }
        await write(tx, actor, "class", classId, { subjectOrder: ids });
      }),

    rename: (actor, kind, id, name) =>
      change(actor, async (tx) => {
        const { name: from } = await lock(tx, kind, id);
        if (from.bn === name.bn && from.en === name.en) return;
        const table = tables[kind];
        await tx.update(table).set({ name }).where(eq(table.id, id));
        await write(tx, actor, kind, id, { from, to: name });
      }),

    archive: (actor, kind, id) =>
      change(actor, async (tx) => {
        await lock(tx, kind, id);
        const table = tables[kind];
        const archived = await tx
          .update(table)
          .set({ archivedAt: sql`now()` })
          .where(and(eq(table.id, id), isNull(table.archivedAt)))
          .returning({ id: table.id });
        if (archived.length > 0) await write(tx, actor, kind, id, { archived: true });
      }),
  };
}

const isNameTaken = (error: unknown) =>
  error instanceof Error &&
  ["classes_name_idx", "subjects_name_idx"].includes(
    (error.cause as { constraint?: string } | undefined)?.constraint ?? "",
  );
