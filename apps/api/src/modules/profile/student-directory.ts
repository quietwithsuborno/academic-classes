import type {
  StudentDetails,
  StudentHistory,
  StudentList,
  StudentSearch,
} from "@academic-classes/contracts/profile";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { DATABASE } from "../../infrastructure/database.module.js";
import { courseTitles } from "../catalog/index.js";
import { heldCourses } from "../enrollment/index.js";
import { StudentAccounts } from "../identity/index.js";
import { StudentProfiles } from "./student-profiles.js";

/**
 * What staff see of students. Each part comes from the module that owns it, and always for
 * everyone on the page at once.
 */
@Injectable()
export class StudentDirectory {
  private readonly logger = new Logger(StudentDirectory.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly accounts: StudentAccounts,
    private readonly profiles: StudentProfiles,
  ) {}

  async list(query: StudentSearch): Promise<StudentList> {
    const { accounts, next } = await this.accounts.list(query);
    const ids = accounts.map(({ id }) => id);
    const [grades, courses] = await Promise.all([
      this.profiles.gradesOf(ids),
      this.coursesOf(ids),
    ]);
    const open = Map.groupBy(
      courses.filter(({ isOpen }) => isOpen),
      ({ studentId }) => studentId,
    );
    return {
      students: accounts.map((account) => ({
        ...account,
        grade: grades.get(account.id) ?? null,
        courses: open.get(account.id) ?? [],
      })),
      next,
    };
  }

  async details(userId: string): Promise<StudentDetails> {
    const account = await this.accounts.details(userId);
    return { ...account, study: await this.studyOf(userId) };
  }

  history(userId: string, before?: string): Promise<StudentHistory> {
    return this.accounts.history(userId, before);
  }

  /** Without this part the account can still be closed or opened, so a failure stays here. */
  private async studyOf(userId: string): Promise<StudentDetails["study"]> {
    try {
      const [{ grade }, courses] = await Promise.all([
        this.profiles.mine(userId),
        this.coursesOf([userId]),
      ]);
      return { grade, courses };
    } catch (error) {
      this.logger.error(error);
      return null;
    }
  }

  private async coursesOf(studentIds: string[]) {
    const held = await heldCourses(this.db, studentIds);
    const titles = await courseTitles(this.db, [...new Set(held.map(({ courseId }) => courseId))]);
    return held.map(({ courseId, ...row }) => {
      const course = titles.get(courseId);
      // A course that was on the site is never deleted.
      if (!course) throw new Error(`Course ${courseId} is gone`);
      return { ...course, ...row };
    });
  }
}
