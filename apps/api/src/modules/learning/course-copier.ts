import type { CopiedCourse, CopyCourseRequest } from "@academic-classes/contracts/catalog";
import type { OutlineDraft } from "@academic-classes/contracts/learning";
import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { QUESTION_BANK } from "../../infrastructure/question-bank.js";
import { copyCourse, findCourseImage } from "../catalog/index.js";
import { FileStore } from "../files/index.js";
import { openCourse, startOutline } from "./course-outline.js";
import { readLive } from "./outline-drafts.js";
import { writeOutline } from "./outline-writer.js";
import { courseOutlines } from "./schema.js";
import { offeredSubjects } from "./syllabus.js";

/** Starts a new course from another one: next year's course is mostly the same. */
@Injectable()
export class CourseCopier {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    @Inject(QUESTION_BANK) private readonly questionBank: QuestionBank,
    private readonly fileStore: FileStore,
  ) {}

  async copy(
    user: SignedInUser,
    sourceId: string,
    request: CopyCourseRequest,
  ): Promise<CopiedCourse> {
    const { classes } = await this.questionBank.classesAndSubjects();
    const imageId = await findCourseImage(this.db, sourceId);
    // Before the transaction, because the storage may be slow. If the rest fails, the new image is
    // one that nobody used, and gets cleaned up.
    const image = imageId && (await this.copyImage(user.id, imageId));

    return this.db.transaction(async (tx) => {
      const { course: source } = await openCourse(tx, user, sourceId, {
        permissions: ["catalog.manageCourses"],
        statuses: ["draft", "published", "archived"],
      });
      const course = await copyCourse(tx, user.id, source, request, image);

      const [outline] = await tx
        .select()
        .from(courseOutlines)
        .where(eq(courseOutlines.courseId, sourceId));
      if (outline) {
        const { live } = await readLive(tx, outline);
        const empty = await startOutline(tx, course.id);
        const current = { outline: empty, ...(await readLive(tx, empty)) };
        const offered = offeredSubjects(classes, outline.qbClassId);
        await writeOutline(tx, user.id, current, withoutDates(live, offered), null);
      }
      await writeAudit(tx, {
        actorId: user.id,
        action: "course.copied",
        target: { type: "course", id: course.id },
        details: { from: sourceId, title: request.title, slug: request.slug },
      });
      return { ...course, imageFailed: imageId !== null && image === null };
    });
  }

  /** A course without its image is still worth having. */
  private async copyImage(userId: string, imageId: string): Promise<string | null> {
    try {
      return (await this.fileStore.copy(userId, imageId)).id;
    } catch (error) {
      const expected = ["STORAGE_UNAVAILABLE", "NOT_FOUND"];
      if (error instanceof ApiError && expected.includes(error.code)) return null;
      throw error;
    }
  }
}

/** Last year's dates are wrong for a new course, and an archived subject cannot be added any more. */
const withoutDates = (live: OutlineDraft, offered: Set<string>): OutlineDraft => ({
  ...live,
  schedule: null,
  subjects: live.subjects
    .filter(({ subjectId }) => offered.has(subjectId))
    .map((subject) => ({
      ...subject,
      chapters: subject.chapters.map((chapter) => ({
        ...chapter,
        lectures: chapter.lectures.map((lecture) => ({ ...lecture, opensAt: null })),
      })),
    })),
});
