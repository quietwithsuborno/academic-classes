import { isDeepStrictEqual } from "node:util";
import {
  type MentorAccounts,
  type MentorContent,
  mentorContentSchema,
  type MentorDraft,
  type MentorDraftRequest,
  mentorDraftSchema,
  type MentorVersions,
  type NewMentor,
  type StaffMentor,
} from "@academic-classes/contracts/site";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { complete } from "../../http/complete.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { brokenRule } from "../../infrastructure/broken-rule.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { FileStore, releaseFile, useWaitingFile } from "../files/index.js";
import { authorize, findTeachers } from "../identity/index.js";
import { saveOrder } from "./order.js";
import { mentorDrafts, mentorLines, mentors, mentorSubjects } from "./schema.js";

type Mentor = typeof mentors.$inferSelect;
type Reader = Pick<Database, "select">;

/** The mentors. A change waits as a draft until someone puts it on the site. */
@Injectable()
export class MentorAdmin {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  /** One transaction that sees one moment, so the versions always belong to the text. */
  read(id: string): Promise<StaffMentor> {
    return this.db.transaction(
      async (tx) => {
        const [mentor] = await tx.select().from(mentors).where(eq(mentors.id, id));
        if (!mentor) throw new ApiError("NOT_FOUND");
        const live = await contentOf(tx, mentor);
        const { draft, draftVersion } = await readDraft(tx, id);
        const photos = await this.fileStore.views(tx, [live.photoFileId, draft?.photoFileId]);
        const photo = (fileId?: string | null) => (fileId && photos.get(fileId)) || null;
        return {
          id,
          slug: mentor.slug,
          version: mentor.version,
          live,
          photo: photo(live.photoFileId),
          draft,
          draftPhoto: photo(draft?.photoFileId),
          draftVersion,
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  async accounts(): Promise<MentorAccounts> {
    return { teachers: await findTeachers(this.db) };
  }

  async create(actorId: string, { subjectId, ...request }: NewMentor): Promise<string> {
    try {
      return await this.db.transaction(async (tx) => {
        await authorize(tx, actorId, "site.edit");
        await expectSubject(tx, subjectId);
        const [mentor] = await tx
          .insert(mentors)
          .values({
            ...request,
            mentorSubjectId: subjectId,
            position: sql`(select count(*) from ${mentors})`,
          })
          .returning({ id: mentors.id });
        if (!mentor) throw new Error("The mentor was not saved");
        await writeAudit(tx, {
          actorId,
          action: "mentor.changed",
          target: { type: "mentor", id: mentor.id },
          details: { from: null, to: { ...request, subjectId } },
        });
        return mentor.id;
      });
    } catch (error) {
      if (brokenRule(error) === "mentors_slug_key") throw new ApiError("SLUG_TAKEN");
      throw error;
    }
  }

  async order(actorId: string, ids: string[]) {
    await this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "site.edit");
      await saveOrder(tx, mentors, ids);
      await writeAudit(tx, {
        actorId,
        action: "mentor.changed",
        target: { type: "site", id: "mentors" },
        details: { order: ids },
      });
    });
  }

  async saveDraft(actorId: string, id: string, { draftVersion, value: next }: MentorDraftRequest) {
    await this.change(actorId, id, draftVersion, async (tx, mentor, draft) => {
      const live = await contentOf(tx, mentor);
      if (isDeepStrictEqual(draft ?? live, next)) return;
      await usePhoto(tx, actorId, mentor, draft, next.photoFileId);
      // Written back to what the site shows already: then nothing waits.
      const value = isDeepStrictEqual(live, next) ? null : next;
      await writeDraft(tx, actorId, id, draftVersion, value);
    });
  }

  /** Throws the waiting changes away. */
  async reset(actorId: string, id: string, { version, draftVersion }: MentorVersions) {
    await this.change(actorId, id, draftVersion, async (tx, mentor, draft) => {
      if (mentor.version !== version) throw new ApiError("VERSION_CONFLICT");
      if (!draft) return;
      await usePhoto(tx, actorId, mentor, draft, mentor.photoFileId);
      await writeDraft(tx, actorId, id, draftVersion, null);
    });
  }

  /** Puts the waiting changes on the site. */
  async apply(actorId: string, id: string, { version, draftVersion }: MentorVersions) {
    try {
      await this.change(actorId, id, draftVersion, async (tx, mentor, draft) => {
        if (mentor.version !== version) throw new ApiError("VERSION_CONFLICT");
        if (!draft) return;
        const from = await contentOf(tx, mentor);
        const to = complete(mentorContentSchema, draft);
        if (!to.isHidden && !to.photoFileId) throw ApiError.missing(["photoFileId"]);
        // Both may have gone while the draft was waiting.
        await expectSubject(tx, to.subjectId);
        if (to.teacherUserId && to.teacherUserId !== from.teacherUserId) {
          const [teacher] = await findTeachers(tx, [to.teacherUserId]);
          if (!teacher) throw ApiError.invalid("teacherUserId");
        }
        await writeDraft(tx, actorId, id, draftVersion, null);
        if (isDeepStrictEqual(from, to)) return;
        await writeMentor(tx, mentor, to);
        if (from.photoFileId && from.photoFileId !== to.photoFileId) {
          await releaseFile(tx, from.photoFileId);
        }
        await writeAudit(tx, {
          actorId,
          action: "mentor.changed",
          target: { type: "mentor", id },
          details: { from, to },
        });
      });
    } catch (error) {
      // One account belongs to one mentor.
      if (brokenRule(error) === "mentors_teacher_user_id_key") throw new ApiError("IN_USE");
      throw error;
    }
  }

  /** The lock makes changes to one mentor wait for each other. */
  private change(
    actorId: string,
    id: string,
    expectedVersion: number,
    run: (tx: Transaction, mentor: Mentor, draft: MentorDraft | null) => Promise<void>,
  ) {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "site.edit");
      const [mentor] = await tx.select().from(mentors).where(eq(mentors.id, id)).for("update");
      if (!mentor) throw new ApiError("NOT_FOUND");
      const { draft, draftVersion } = await readDraft(tx, id);
      if (draftVersion !== expectedVersion) throw new ApiError("VERSION_CONFLICT");
      await run(tx, mentor, draft);
    });
  }
}

async function contentOf(db: Reader, mentor: Mentor): Promise<MentorContent> {
  const lines = await db
    .select()
    .from(mentorLines)
    .where(eq(mentorLines.mentorId, mentor.id))
    .orderBy(mentorLines.position);
  const linesOf = (kind: "education" | "experience") =>
    lines.filter((line) => line.kind === kind).map(({ text }) => text);
  return {
    name: mentor.name,
    university: mentor.university,
    subjectId: mentor.mentorSubjectId,
    photoFileId: mentor.photoFileId,
    teachingSince: mentor.teachingSince,
    bio: mentor.bio,
    introVideo: mentor.introVideoId,
    facebookUrl: mentor.facebookUrl,
    youtubeUrl: mentor.youtubeUrl,
    education: linesOf("education"),
    experience: linesOf("experience"),
    teacherUserId: mentor.teacherUserId,
    isHidden: mentor.isHidden,
  };
}

async function writeMentor(tx: Transaction, mentor: Mentor, content: MentorContent) {
  const { education, experience, subjectId, introVideo, ...values } = content;
  await tx
    .update(mentors)
    .set({
      ...values,
      mentorSubjectId: subjectId,
      introVideoId: introVideo,
      version: mentor.version + 1,
    })
    .where(eq(mentors.id, mentor.id));
  await tx.delete(mentorLines).where(eq(mentorLines.mentorId, mentor.id));
  const lines = ([["education", education], ["experience", experience]] as const).flatMap(
    ([kind, texts]) => texts.map((text, position) => ({ mentorId: mentor.id, kind, position, text })),
  );
  if (lines.length > 0) await tx.insert(mentorLines).values(lines);
}

/** Nobody can delete the subject until this transaction ends. */
async function expectSubject(tx: Transaction, id: string) {
  const [subject] = await tx
    .select({ id: mentorSubjects.id })
    .from(mentorSubjects)
    .where(eq(mentorSubjects.id, id))
    .for("key share");
  if (!subject) throw ApiError.invalid("subjectId");
}

const usePhoto = (
  tx: Transaction,
  actorId: string,
  mentor: Mentor,
  draft: MentorDraft | null,
  next: string | null,
) =>
  useWaitingFile(tx, actorId, "mentorPhoto", "value.photoFileId", {
    live: mentor.photoFileId,
    waiting: draft?.photoFileId ?? null,
    next,
  });

async function readDraft(db: Reader, mentorId: string) {
  const [row] = await db.select().from(mentorDrafts).where(eq(mentorDrafts.mentorId, mentorId));
  return {
    draft: row?.value ? mentorDraftSchema.parse(row.value) : null,
    draftVersion: row?.version ?? 0,
  };
}

/** The mentor is locked and the version was checked. The row stays, also when it is empty. */
async function writeDraft(
  tx: Transaction,
  updatedBy: string,
  mentorId: string,
  oldVersion: number,
  value: MentorDraft | null,
) {
  const change = { value, updatedBy, version: oldVersion + 1 };
  await tx
    .insert(mentorDrafts)
    .values({ mentorId, ...change })
    .onConflictDoUpdate({ target: mentorDrafts.mentorId, set: change });
}
