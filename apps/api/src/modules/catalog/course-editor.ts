import { isDeepStrictEqual } from "node:util";
import type {
  CourseContentRequest,
  CourseListingRequest,
  NewCourse,
  NewCourseRequest,
  RestoreCourseRequest,
  Version,
} from "@academic-classes/contracts/catalog";
import type { Permission } from "@academic-classes/contracts/identity";
import type { AuditAction } from "@academic-classes/contracts/staff";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit, writeAuditOfFields } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { authorize } from "../identity/index.js";
import { findMentorIds } from "../site-content/index.js";
import { courseAccess, lockCourse } from "./course-access.js";
import {
  missingForSite,
  readLists,
  saveFaqs,
  saveFeatures,
  saveMentors,
} from "./course-content.js";
import { courses, courseSlugs, grades } from "./schema.js";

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
      await this.takeSlug(tx, course.id, slug);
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
  saveContent(user: SignedInUser, id: string, request: CourseContentRequest): Promise<Version> {
    const { version, overviewVideo: overviewVideoId, description, features, faqs } = request;
    return this.db.transaction(async (tx) => {
      const course = await lockCourse(tx, id);
      // After the lock: a Teacher who was just taken off the course must not get through.
      await courseAccess(tx, user, id);
      this.expect(course, version, "draft");

      const lists = await readLists(tx, id);
      const changed = differences(
        { ...lists, description: course.description, overviewVideoId: course.overviewVideoId },
        { description, overviewVideoId, features, faqs },
      );
      if (changed.length === 0) return { version };

      if (changed.includes("features")) await saveFeatures(tx, id, features);
      if (changed.includes("faqs")) await saveFaqs(tx, id, faqs);
      await writeAuditOfFields(
        tx,
        {
          actorId: user.id,
          action: "course.contentChanged",
          target: { type: "course", id },
        },
        changed,
      );
      return this.update(tx, course, { description, overviewVideoId });
    });
  }

  saveListing(actorId: string, id: string, request: CourseListingRequest): Promise<Version> {
    const { version, title, slug, mentorIds, priceTaka, display } = request;
    return this.db.transaction(async (tx) => {
      await authorize(tx, actorId, "catalog.manageCourses");
      const course = await lockCourse(tx, id);
      this.expect(course, version, "draft");

      const lists = await readLists(tx, id);
      const next = { title, slug, mentorIds, priceTaka, display };
      const changed = differences({ ...course, ...lists }, next);
      if (changed.length === 0) return { version };

      const target = { type: "course", id } as const;
      if (changed.includes("mentorIds")) {
        const known = await findMentorIds(tx, mentorIds);
        if (known.length < mentorIds.length) throw ApiError.invalid("mentorIds");
        await saveMentors(tx, id, mentorIds);
      }
      if (changed.includes("slug")) {
        // Nobody has seen the address of a draft, so the old one is free again.
        await this.dropSlugs(tx, id);
        await this.takeSlug(tx, id, slug);
        await writeAudit(tx, {
          actorId,
          action: "course.listingChanged",
          target,
          details: { fields: ["slug"], from: course.slug, to: slug },
        });
      }
      if (changed.includes("priceTaka")) {
        await writeAudit(tx, {
          actorId,
          action: "course.priceChanged",
          target,
          details: { from: course.priceTaka, to: priceTaka },
        });
      }
      await writeAuditOfFields(
        tx,
        { actorId, action: "course.listingChanged", target },
        changed.filter((field) => field !== "slug" && field !== "priceTaka"),
      );
      return this.update(tx, course, { title, slug, priceTaka, display });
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
        await this.dropSlugs(tx, id);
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
        await this.takeSlug(tx, id, slug);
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

  private async takeSlug(tx: Transaction, courseId: string, slug: string) {
    // Waits for someone who is taking the same address right now, then adds nothing.
    const taken = await tx
      .insert(courseSlugs)
      .values({ slug, courseId })
      .onConflictDoNothing()
      .returning({ slug: courseSlugs.slug });
    if (taken.length === 0) throw new ApiError("SLUG_TAKEN");
  }

  /** Only for a course that never was on the site. The database refuses it for any other. */
  private async dropSlugs(tx: Transaction, courseId: string) {
    await tx.delete(courseSlugs).where(eq(courseSlugs.courseId, courseId));
  }
}

/** The names of the fields that are different in `next`. */
function differences<T extends object>(current: T, next: Partial<T>): string[] {
  return Object.entries(next)
    .filter(([name, value]) => !isDeepStrictEqual(current[name as keyof T], value))
    .map(([name]) => name);
}
