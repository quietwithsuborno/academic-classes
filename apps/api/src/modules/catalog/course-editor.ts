import {
  type CourseContentRequest,
  courseContentSchema,
  type CourseListingRequest,
  courseListingSchema,
  type CourseSaved,
  type NewCourse,
  type NewCourseRequest,
  type RestoreCourseRequest,
  type Version,
} from "@academic-classes/contracts/catalog";
import type { Permission } from "@academic-classes/contracts/identity";
import type { AuditAction } from "@academic-classes/contracts/staff";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { complete } from "../../http/complete.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit, writeAuditOfFields } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { releaseFile, useFile } from "../files/index.js";
import { authorize } from "../identity/index.js";
import { findMentorIds } from "../site-content/index.js";
import { courseAccess, lockCourse } from "./course-access.js";
import { missingForSite, readLists } from "./course-content.js";
import { saveForLater } from "./course-drafts.js";
import {
  contentOf,
  dropSlugs,
  listingOf,
  takeSlug,
  writeContent,
  writeListing,
} from "./course-writer.js";
import { courses, grades } from "./schema.js";

type Course = typeof courses.$inferSelect;
type Values = Partial<typeof courses.$inferInsert>;

/** Everything staff can change about a course itself. Every change is in the audit log. */
@Injectable()
export class CourseEditor {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  create(actorId: string, { title, slug, gradeId }: NewCourseRequest): Promise<NewCourse> {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "catalog.manageCourses");
      const [grade] = await tx
        .select({ id: grades.id })
        .from(grades)
        .where(eq(grades.id, gradeId));
      if (!grade) throw ApiError.invalid("gradeId");

      const [course] = await tx
        .insert(courses)
        .values({ title, slug, gradeId, createdBy: actorId })
        .returning({ id: courses.id, version: courses.version });
      if (!course) throw new Error("The course was not saved");
      await takeSlug(tx, course.id, slug);
      await writeAudit(tx, {
        actorId,
        action: "course.created",
        target: { type: "course", id: course.id },
        details: { title, slug, gradeId },
      });
      return course;
    });
  }

  /** The part a Teacher may change too, in an assigned course. */
  saveContent(user: SignedInUser, id: string, request: CourseContentRequest): Promise<CourseSaved> {
    const { version, draftVersion, ...next } = request;
    return this.db.transaction(async (tx) => {
      const course = await lockCourse(tx, id);
      // After the lock: a Teacher who was just taken off the course must not get through.
      const access = await courseAccess(tx, user, id);
      if (access === "teach") this.expect(course, version, "draft", "published");
      else this.expect(course, version, "draft", "published", "archived");
      const live = contentOf(course, await readLists(tx, id));
      if (course.status !== "draft") {
        return { version, ...(await saveForLater(tx, user.id, id, "content", draftVersion, live, next)) };
      }

      const { changed, values } = await writeContent(tx, id, live, complete(courseContentSchema, next));
      if (changed.length === 0) return { version, draftVersion };
      await writeAuditOfFields(
        tx,
        { actorId: user.id, action: "course.contentChanged", target: { type: "course", id } },
        changed,
      );
      return { ...(await this.update(tx, course, values)), draftVersion };
    });
  }

  saveListing(actorId: string, id: string, request: CourseListingRequest): Promise<CourseSaved> {
    const { version, draftVersion, ...next } = request;
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "catalog.manageCourses");
      const course = await lockCourse(tx, id);
      this.expect(course, version, "draft", "published", "archived");
      const live = listingOf(course, await readLists(tx, id));
      const known = await findMentorIds(tx, next.mentorIds);
      if (known.length < next.mentorIds.length) throw ApiError.invalid("mentorIds");
      if (course.status !== "draft") {
        return { version, ...(await saveForLater(tx, actorId, id, "listing", draftVersion, live, next)) };
      }

      const listing = complete(courseListingSchema, next);
      const [old, image] = [live.imageFileId, listing.imageFileId];
      if (image && image !== old) {
        await useFile(tx, actorId, "courseImage", image, "imageFileId");
      }
      const { changed, values } = await writeListing(tx, actorId, course, live, listing);
      if (changed.length === 0) return { version, draftVersion };
      await writeAuditOfFields(
        tx,
        { actorId, action: "course.listingChanged", target: { type: "course", id } },
        // These two have entries of their own.
        changed.filter((field) => field !== "slug" && field !== "priceTaka"),
      );
      const saved = await this.update(tx, course, values);
      if (old && image !== old) await releaseFile(tx, old);
      return { ...saved, draftVersion };
    });
  }

  /** Also puts an archived course back on the site. */
  publish(actorId: string, id: string, version: number): Promise<Version> {
    return this.move(actorId, id, version, {
      permission: "catalog.manageCourses",
      from: ["draft", "archived"],
      action: "course.published",
      run: async (_tx, course) => {
        const missing = missingForSite(course);
        if (missing.length > 0) {
          throw new ApiError("COURSE_NOT_READY", {
            fields: missing.map((path) => ({ path, code: "MISSING" })),
          });
        }
        return {
          status: "published",
          firstPublishedAt: course.firstPublishedAt ?? new Date(),
        };
      },
    });
  }

  /** Nobody can buy it any more. */
  archive(actorId: string, id: string, version: number): Promise<Version> {
    return this.move(actorId, id, version, {
      permission: "catalog.manageCourses",
      from: ["published"],
      action: "course.archived",
      run: async () => ({ status: "archived" }),
    });
  }

  /** Only a course that never was on the site. Everything in it stays, only its address is free. */
  discard(actorId: string, id: string, version: number): Promise<Version> {
    return this.move(actorId, id, version, {
      permission: "catalog.deleteCourses",
      from: ["draft"],
      action: "course.discarded",
      run: async (tx) => {
        await dropSlugs(tx, id);
        return { status: "discarded", slug: null };
      },
    });
  }

  restore(actorId: string, id: string, request: RestoreCourseRequest): Promise<Version> {
    const { version, slug } = request;
    return this.move(actorId, id, version, {
      permission: "catalog.manageCourses",
      from: ["discarded"],
      action: "course.restored",
      run: async (tx) => {
        await takeSlug(tx, id, slug);
        return { status: "draft", slug };
      },
    });
  }

  /** A change of status. `run` returns the new values. */
  private move(
    actorId: string,
    id: string,
    version: number,
    change: {
      permission: Permission;
      from: Course["status"][];
      action: AuditAction;
      run: (tx: Transaction, course: Course) => Promise<Values>;
    },
  ): Promise<Version> {
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, change.permission);
      const course = await lockCourse(tx, id);
      this.expect(course, version, ...change.from);
      const values = await change.run(tx, course);
      await writeAudit(tx, {
        actorId,
        action: change.action,
        target: { type: "course", id },
        details: {
          from: course.status,
          to: values.status,
          ...("slug" in values && { slug: { from: course.slug, to: values.slug } }),
        },
      });
      return this.update(tx, course, values);
    });
  }

  private expect(course: Course, version: number, ...statuses: Course["status"][]) {
    if (course.version !== version) throw new ApiError("VERSION_CONFLICT");
    if (!statuses.includes(course.status)) throw new ApiError("COURSE_STATE");
  }

  private async update(tx: Transaction, course: Course, values: Values): Promise<Version> {
    const version = course.version + 1;
    await tx
      .update(courses)
      .set({ ...values, version })
      .where(eq(courses.id, course.id));
    return { version };
  }
}
