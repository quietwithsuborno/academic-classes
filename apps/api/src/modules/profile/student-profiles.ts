import type { MyProfile, MyProfileRequest } from "@academic-classes/contracts/profile";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { inArray } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { gradeNames, isOpenGrade } from "../catalog/index.js";
import { requireActiveUser } from "../identity/index.js";
import { studentProfiles } from "./schema.js";

@Injectable()
export class StudentProfiles {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async mine(userId: string): Promise<MyProfile> {
    const grades = await this.gradesOf([userId]);
    return { grade: grades.get(userId) ?? null };
  }

  async save(userId: string, { gradeId }: MyProfileRequest) {
    await this.db.transaction(async (tx) => {
      await requireActiveUser(tx, userId);
      if (!(await isOpenGrade(tx, gradeId))) throw ApiError.invalid("gradeId");
      await tx
        .insert(studentProfiles)
        .values({ userId, gradeId })
        .onConflictDoUpdate({ target: studentProfiles.userId, set: { gradeId } });
    });
  }

  /** The class each of these people chose. Whoever chose none is not in the answer. */
  async gradesOf(userIds: string[]) {
    const rows = await this.db
      .select({ userId: studentProfiles.userId, gradeId: studentProfiles.gradeId })
      .from(studentProfiles)
      .where(inArray(studentProfiles.userId, userIds));
    const names = await gradeNames(this.db, [...new Set(rows.map(({ gradeId }) => gradeId))]);
    return new Map(
      rows.flatMap(({ userId, gradeId }) => {
        const grade = names.get(gradeId);
        return grade ? [[userId, grade] as const] : [];
      }),
    );
  }
}
