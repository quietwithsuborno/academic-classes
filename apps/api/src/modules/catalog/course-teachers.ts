import type { CoursesOfTeacher, CourseTeachers, Version } from "@academic-classes/contracts/catalog";
import type { Database, Transaction } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { writeAudit } from "../../infrastructure/audit.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { authorizeSuperAdmin, findTeachers } from "../identity/index.js";
import { findMentorOfTeacher } from "../site-content/index.js";
import { courseAccess, lockCourse } from "./course-access.js";
import { readLists, saveMentors } from "./course-content.js";
import { readDrafts, saveForLater } from "./course-drafts.js";
import { listingOf } from "./course-writer.js";
import { courses, courseTeachers, grades } from "./schema.js";

/** Who works on which course. Students never see this. */
@Injectable()
export class CourseTeacherAdmin {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(user: SignedInUser, courseId: string): Promise<CourseTeachers> {
    await courseAccess(this.db, user, courseId);
    const assignments = await this.db
      .select()
      .from(courseTeachers)
      .where(eq(courseTeachers.courseId, courseId))
      .orderBy(courseTeachers.assignedAt);
    const people = await findTeachers(
      this.db,
      assignments.map(({ userId }) => userId),
    );
    return {
      teachers: assignments.flatMap(({ userId, roleGrant, assignedAt }) => {
        // The role changed since then, so this assignment is over.
        const person = people.find((one) => one.id === userId && one.roleGrant === roleGrant);
        return person ? [{ ...person, assignedAt: assignedAt.toISOString() }] : [];
      }),
    };
  }

  /** Where this person works as a Teacher now. Empty for everyone else. */
  async coursesOf(userId: string): Promise<CoursesOfTeacher> {
    const [teacher] = await findTeachers(this.db, [userId]);
    if (!teacher) return { courses: [] };
    const rows = await this.db
      .select({
        id: courses.id,
        title: courses.title,
        grade: { id: grades.id, name: grades.name },
        status: courses.status,
        assignedAt: courseTeachers.assignedAt,
      })
      .from(courseTeachers)
      .innerJoin(courses, eq(courses.id, courseTeachers.courseId))
      .innerJoin(grades, eq(grades.id, courses.gradeId))
      .where(
        and(
          eq(courseTeachers.userId, userId),
          eq(courseTeachers.roleGrant, teacher.roleGrant),
          ne(courses.status, "discarded"),
        ),
      )
      .orderBy(desc(courseTeachers.assignedAt), desc(courses.id));
    return {
      courses: rows.map((row) => ({ ...row, assignedAt: row.assignedAt.toISOString() })),
    };
  }

  /**
   * Also shows the Teacher's own mentor page on the course, if there is one. On the site that waits
   * with the other changes. The page reads the course again after this.
   */
  assign(actorId: string, courseId: string, userId: string): Promise<Version> {
    return this.db.transaction(async (tx) => {
      await authorizeSuperAdmin(tx, actorId);
      const course = await lockCourse(tx, courseId);
      if (course.status === "discarded") throw new ApiError("COURSE_STATE");
      const [teacher] = await findTeachers(tx, [userId]);
      if (teacher?.status !== "active") throw ApiError.invalid("userId");

      const { roleGrant } = teacher;
      const [current] = await tx.select().from(courseTeachers).where(assignment(courseId, userId));
      if (current?.roleGrant === roleGrant) return { version: course.version };

      const values = { roleGrant, assignedBy: actorId, assignedAt: sql`now()` };
      await tx
        .insert(courseTeachers)
        .values({ courseId, userId, ...values })
        .onConflictDoUpdate({
          target: [courseTeachers.courseId, courseTeachers.userId],
          set: values,
        });
      const mentorId = await this.addMentorOf(tx, actorId, course, userId);
      await writeAudit(tx, {
        actorId,
        action: "course.teacherAssigned",
        target: { type: "course", id: courseId },
        details: { userId, staffRoleGrant: roleGrant, ...(mentorId && { mentorId }) },
      });
      if (!mentorId || course.status !== "draft") return { version: course.version };
      const version = course.version + 1;
      await tx.update(courses).set({ version }).where(eq(courses.id, courseId));
      return { version };
    });
  }

  async remove(actorId: string, courseId: string, userId: string) {
    await this.db.transaction(async (tx) => {
      await authorizeSuperAdmin(tx, actorId);
      await lockCourse(tx, courseId);
      const [removed] = await tx
        .delete(courseTeachers)
        .where(assignment(courseId, userId))
        .returning();
      if (!removed) throw new ApiError("NOT_FOUND");
      await writeAudit(tx, {
        actorId,
        action: "course.teacherRemoved",
        target: { type: "course", id: courseId },
        details: { userId, staffRoleGrant: removed.roleGrant },
      });
    });
  }

  /** Returns the mentor when one was added. */
  private async addMentorOf(
    tx: Transaction,
    actorId: string,
    course: typeof courses.$inferSelect,
    userId: string,
  ): Promise<string | undefined> {
    const mentorId = await findMentorOfTeacher(tx, userId);
    const live = listingOf(course, await readLists(tx, course.id));
    const { value, version } = (await readDrafts(tx, course.id)).listing;
    const listing = value ?? live;
    if (!mentorId || listing.mentorIds.includes(mentorId)) return undefined;
    const mentorIds = [...listing.mentorIds, mentorId];
    if (course.status === "draft") await saveMentors(tx, course.id, mentorIds);
    // What is on the site changes only when someone puts it there.
    else await saveForLater(tx, actorId, course.id, "listing", version, live, { ...listing, mentorIds });
    return mentorId;
  }
}

const assignment = (courseId: string, userId: string) =>
  and(eq(courseTeachers.courseId, courseId), eq(courseTeachers.userId, userId));
