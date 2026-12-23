import { localizedText } from "@academic-classes/db";
import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  integer,
  pgPolicy,
  pgSchema,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Every Question Bank table lives in this schema and no other module reads it.
 * Every table needs a workspace_id column and a Row-Level Security policy on it.
 */
export const questionBank = pgSchema("question_bank");

const currentWorkspace = sql`nullif(current_setting('app.workspace_id', true), '')::uuid`;

/** Rows are made only by a migration. */
export const workspaces = questionBank.table(
  "workspaces",
  { id: uuid().primaryKey(), name: text().notNull() },
  (table) => [
    check("workspaces_name_check", sql`btrim(${table.name}) <> ''`),
    pgPolicy("own_workspace", { using: sql`${table.id} = ${currentWorkspace}` }),
  ],
);

const itemColumns = {
  id: uuid().primaryKey().default(sql`uuidv7()`),
  workspaceId: uuid("workspace_id").notNull(),
  name: localizedText().notNull(),
  position: integer().notNull().default(0),
  /** No longer offered for new work. Courses that already use it keep it. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
};

export const classes = questionBank.table(
  "classes",
  itemColumns,
  (table) => [
    foreignKey({ columns: [table.workspaceId], foreignColumns: [workspaces.id] }),
    unique("classes_id_workspace_id_key").on(table.id, table.workspaceId),
    uniqueIndex("classes_name_idx")
      .on(table.workspaceId, sql`(${table.name} ->> 'bn')`)
      .where(sql`${table.archivedAt} is null`),
    pgPolicy("own_workspace", { using: sql`${table.workspaceId} = ${currentWorkspace}` }),
  ],
);

export const subjects = questionBank.table(
  "subjects",
  {
    ...itemColumns,
    /** Never changes: courses rely on it. The app role may not update it. */
    classId: uuid("class_id").notNull(),
  },
  (table) => [
    // Foreign keys are checked without Row-Level Security, so the workspace must be part of the key.
    foreignKey({
      name: "subjects_class_fk",
      columns: [table.classId, table.workspaceId],
      foreignColumns: [classes.id, classes.workspaceId],
    }),
    uniqueIndex("subjects_name_idx")
      .on(table.classId, sql`(${table.name} ->> 'bn')`)
      .where(sql`${table.archivedAt} is null`),
    pgPolicy("own_workspace", { using: sql`${table.workspaceId} = ${currentWorkspace}` }),
  ],
);
