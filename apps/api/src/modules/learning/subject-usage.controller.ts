import { type SubjectUsage, subjectUsageSchema } from "@academic-classes/contracts/learning";
import type { Database } from "@academic-classes/db";
import { Controller, Get, Inject } from "@nestjs/common";
import { and, count, isNull, notInArray } from "drizzle-orm";
import { RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { discardedCourseIds } from "../catalog/index.js";
import { courseSubjects } from "./schema.js";

/** How many courses use each subject, to know it before archiving one. */
@Controller("staff/subject-usage")
export class SubjectUsageController {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  @RequirePermission("catalog.manageCourses")
  @Answers(subjectUsageSchema)
  @Get()
  async read(): Promise<SubjectUsage> {
    const discarded = await discardedCourseIds(this.db);
    const subjects = await this.db
      .select({ subjectId: courseSubjects.subjectId, courses: count() })
      .from(courseSubjects)
      .where(and(isNull(courseSubjects.removedAt), notInArray(courseSubjects.courseId, discarded)))
      .groupBy(courseSubjects.subjectId);
    return { subjects };
  }
}
