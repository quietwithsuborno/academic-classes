import type { MyCourses } from "@academic-classes/contracts/enrollment";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { desc, eq, max, min, sql } from "drizzle-orm";
import { DATABASE } from "../../infrastructure/database.module.js";
import { courseCards } from "../catalog/index.js";
import { FileStore } from "../files/index.js";
import { holdsNow } from "./course-access.js";
import { enrollments, grants } from "./schema.js";

@Injectable()
export class MyCourseReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  /** Also the ones that have ended, so nobody wonders where a course went. */
  async read(userId: string): Promise<MyCourses> {
    const since = min(grants.startsAt).mapWith(grants.startsAt);
    const rows = await this.db
      .select({
        courseId: enrollments.courseId,
        since,
        isOpen: sql<boolean>`bool_or(${holdsNow})`,
        // One without a last day wins over the ones with.
        lastDay: sql<string | null>`case when bool_or(${holdsNow} and ${grants.lastDay} is null)
          then null else ${max(grants.lastDay)} end`,
      })
      .from(enrollments)
      .innerJoin(grants, eq(grants.enrollmentId, enrollments.id))
      .where(sql`${enrollments.studentId} = ${userId} and ${grants.wasActive}`)
      .groupBy(enrollments.courseId)
      .orderBy(desc(since), desc(enrollments.courseId));
    const cards = await courseCards(
      this.db,
      this.fileStore,
      rows.map(({ courseId }) => courseId),
    );
    return {
      courses: rows.map(({ courseId, since, ...row }) => {
        const card = cards.get(courseId);
        // A course that was on the site is never deleted.
        if (!card) throw new Error(`Course ${courseId} is gone`);
        return { ...card, ...row, since: since?.toISOString() ?? "" };
      }),
    };
  }
}
