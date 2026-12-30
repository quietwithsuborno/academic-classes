import { isDeepStrictEqual } from "node:util";
import type {
  CourseVersions,
  OutlineDraft,
  OutlineDraftRequest,
  OutlineSaved,
} from "@academic-classes/contracts/learning";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { applyCourseDrafts, resetCourseDrafts } from "../catalog/index.js";
import { openCourse, openSince, readOutline, startOutline } from "./course-outline.js";
import { keepsEverything, needsAdmin, normalized } from "./outline-draft.js";
import { readLive, readOutlineDraft, writeOutlineDraft } from "./outline-drafts.js";
import { writeOutline } from "./outline-writer.js";
import { offeredSubjects } from "./syllabus.js";

/**
 * Changes to a course that has been on the site. They wait, and one button puts all of them there
 * in one transaction. It lives here because Learning may call Catalog, and not the other way round.
 */
@Injectable()
export class CoursePublisher {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
  ) {}

  async saveOutline(
    user: SignedInUser,
    courseId: string,
    request: OutlineDraftRequest,
  ): Promise<OutlineSaved> {
    const next = normalized(request.value);
    const { classes } = await this.questionBank.classesAndSubjects();
    return this.db.transaction(async (tx) => {
      const { access } = await openCourse(tx, user, courseId, {
        statuses: ["published", "archived"],
      });
      const outline =
        (await readOutline(tx, courseId, request.version)) ?? (await startOutline(tx, courseId));
      const draft = await readOutlineDraft(tx, courseId);
      if (draft.version !== request.draftVersion) throw new ApiError("VERSION_CONFLICT");
      const { syllabus, live } = await readLive(tx, outline);
      const saved = { version: outline.version, draftVersion: draft.version };
      const current = draft.value ?? live;
      if (isDeepStrictEqual(current, next)) return saved;

      if (access === "teach" && needsAdmin(current, next)) throw new ApiError("NEEDS_ADMIN");
      // Someone may have this course, and nobody can go on in that layout before there are exams.
      if (next.layout === 2 && live.layout !== 2) throw new ApiError("COURSE_STATE");
      if (!keepsEverything(syllabus, next)) throw ApiError.invalid("value.subjects");
      expectKnownSubjects(live, next, offeredSubjects(classes, outline.qbClassId));
      // Written back to what the site shows already: then nothing waits.
      const value = isDeepStrictEqual(live, next) ? null : next;
      const draftVersion = await writeOutlineDraft(tx, user.id, courseId, draft.version, value);
      return { ...saved, draftVersion };
    });
  }

  /** Puts everything that waits on the site. For a Teacher that is the text and the syllabus. */
  async apply(user: SignedInUser, courseId: string, versions: CourseVersions) {
    const { classes } = await this.questionBank.classesAndSubjects();
    await this.db.transaction(async (tx) => {
      const { course, outline, draft, courseVersions } = await this.open(
        tx,
        user,
        courseId,
        versions,
      );
      const fields = await applyCourseDrafts(tx, user.id, course, courseVersions);

      let details: Record<string, unknown> = { fields };
      if (outline && draft.value) {
        const next = draft.value;
        const { syllabus, live } = await readLive(tx, outline);
        const missing = unfinished(next);
        if (missing.length > 0) throw ApiError.missing(missing);
        expectKnownSubjects(live, next, offeredSubjects(classes, outline.qbClassId));
        await writeOutline(tx, user.id, { outline, syllabus, live }, next, openSince(course, outline));
        await writeOutlineDraft(tx, user.id, courseId, draft.version, null);
        details = {
          fields: [...fields, "syllabus"],
          ...(live.layout !== next.layout && { layout: { from: live.layout, to: next.layout } }),
          ...(!isDeepStrictEqual(live.schedule, next.schedule) && {
            schedule: { from: live.schedule, to: next.schedule },
          }),
        };
      } else if (fields.length === 0) return;
      await writeAudit(tx, {
        actorId: user.id,
        action: "course.applied",
        target: { type: "course", id: courseId },
        details,
      });
    });
  }

  /** Throws away what waits. The site stays as it is. */
  async reset(user: SignedInUser, courseId: string, versions: CourseVersions) {
    await this.db.transaction(async (tx) => {
      const { course, draft, courseVersions } = await this.open(tx, user, courseId, versions);
      await resetCourseDrafts(tx, user.id, course, courseVersions);
      if (draft.value) await writeOutlineDraft(tx, user.id, courseId, draft.version, null);
    });
  }

  /** Nothing goes on when anyone saved something that the page did not show yet. */
  private async open(
    tx: Transaction,
    user: SignedInUser,
    courseId: string,
    versions: CourseVersions,
  ) {
    const manages = user.permissions.has("catalog.manageCourses");
    const { course, access } = await openCourse(tx, user, courseId, {
      permissions: manages ? ["catalog.manageCourses"] : [],
      statuses: ["published", "archived"],
    });
    const outline = await readOutline(tx, courseId, versions.outlineVersion);
    const draft = await readOutlineDraft(tx, courseId);
    if (course.version !== versions.version || draft.version !== versions.outlineDraftVersion) {
      throw new ApiError("VERSION_CONFLICT");
    }
    if (access === "teach" && outline && draft.value) {
      const { live } = await readLive(tx, outline);
      if (needsAdmin(live, draft.value)) throw new ApiError("NEEDS_ADMIN");
    }
    const courseVersions = {
      content: versions.contentVersion,
      ...(access === "manage" && { listing: versions.listingVersion }),
    };
    return { course, outline, draft, courseVersions };
  }
}

/** A new subject has to be one of the class, and each subject is there once. */
function expectKnownSubjects(live: OutlineDraft, next: OutlineDraft, offered: Set<string>) {
  const known = new Set(live.subjects.map(({ subjectId }) => subjectId));
  const wanted = next.subjects.map(({ subjectId }) => subjectId);
  if (
    new Set(wanted).size < wanted.length ||
    !wanted.every((id) => known.has(id) || offered.has(id))
  ) {
    throw ApiError.invalid("value.subjects");
  }
}

/** Where a name is still empty. */
function unfinished({ subjects }: OutlineDraft): string[] {
  const empty = ({ title }: { title: { bn: string } }) => title.bn === "";
  return subjects.flatMap(({ chapters }, s) =>
    chapters.flatMap((chapter, c) => {
      const place = `outline.subjects.${s}.chapters.${c}`;
      return [
        ...(empty(chapter) ? [`${place}.title.bn`] : []),
        ...chapter.lectures.flatMap((lecture, l) =>
          empty(lecture) ? [`${place}.lectures.${l}.title.bn`] : [],
        ),
      ];
    }),
  );
}
