import { z } from "zod";
import { localizedText, localizedTextSchema } from "./text.ts";

/** One customer of the Question Bank. Academic Classes is one workspace. */
export const workspaceIdSchema = z.uuid().brand<"WorkspaceId">();
export type WorkspaceId = z.infer<typeof workspaceIdSchema>;

/** The migration of the Question Bank creates this workspace. */
export const academicClassesWorkspaceId = workspaceIdSchema.parse(
  "019b4a00-0000-7000-8000-000000000001",
);

/** What a person may do in the Question Bank. These names are stored in the database. */
export const qbPermissions = [
  "qb.addQuestion",
  "qb.aiImport",
  "qb.reports",
  "qb.approve",
  "qb.deleteQuestion",
  "qb.papers",
  "qb.topics",
  "qb.aiUsage",
] as const;
export type QbPermission = (typeof qbPermissions)[number];

/** Who is asking. The Question Bank does not know the roles of the LMS. */
export type QbActor = { userId: string; permissions: ReadonlySet<QbPermission> };

const qbItemSchema = z.object({
  id: z.uuid(),
  name: localizedTextSchema,
  /** Not offered for new work any more. Courses that already use it keep it. */
  archived: z.boolean(),
});

/** Answer of GET /staff/qb/classes, archived ones too. */
export const qbClassListSchema = z.object({
  classes: z.array(qbItemSchema.extend({ subjects: z.array(qbItemSchema) })),
});
export type QbClassList = z.infer<typeof qbClassListSchema>;

const qbName = localizedText(100);

/** Body of POST /staff/qb/classes, and of a new name for a class or a subject. */
export const qbNameRequestSchema = z.strictObject({ name: qbName });
export type QbNameRequest = z.infer<typeof qbNameRequestSchema>;

/** Body of POST /staff/qb/subjects. A subject never moves to another class. */
export const newQbSubjectRequestSchema = z.strictObject({ classId: z.uuid(), name: qbName });
export type NewQbSubjectRequest = z.infer<typeof newQbSubjectRequestSchema>;

/** Body of PUT /staff/qb/subjects/order: every subject of the class, archived ones too, once each. */
export const qbSubjectOrderRequestSchema = z.strictObject({
  classId: z.uuid(),
  ids: z
    .array(z.uuid())
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length),
});
export type QbSubjectOrderRequest = z.infer<typeof qbSubjectOrderRequestSchema>;

export const qbItemParamsSchema = z.object({ id: z.uuid() });
export type QbItemParams = z.infer<typeof qbItemParamsSchema>;

/** Answer of adding a class or a subject. */
export const newQbItemSchema = z.object({ id: z.uuid() });
export type NewQbItem = z.infer<typeof newQbItemSchema>;

/** What other code may ask the Question Bank. Changes need "qb.topics" and can throw a QbError. */
export interface QuestionBank {
  classesAndSubjects(): Promise<QbClassList>;
  addClass(actor: QbActor, name: QbNameRequest["name"]): Promise<NewQbItem>;
  addSubject(actor: QbActor, subject: NewQbSubjectRequest): Promise<NewQbItem>;
  /** Throws VERSION_CONFLICT when the list has changed: a subject is missing or new. */
  orderSubjects(actor: QbActor, order: QbSubjectOrderRequest): Promise<void>;
  rename(
    actor: QbActor,
    kind: "class" | "subject",
    id: string,
    name: QbNameRequest["name"],
  ): Promise<void>;
  archive(actor: QbActor, kind: "class" | "subject", id: string): Promise<void>;
}

export type QbErrorCode = "FORBIDDEN" | "NOT_FOUND" | "NAME_TAKEN" | "VERSION_CONFLICT";

export class QbError extends Error {
  readonly code: QbErrorCode;
  constructor(code: QbErrorCode) {
    super(code);
    this.code = code;
  }
}
