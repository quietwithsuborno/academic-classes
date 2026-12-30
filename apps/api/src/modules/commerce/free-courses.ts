import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { grantFree } from "../enrollment/index.js";
import { requireActiveUser } from "../identity/index.js";
import { readChoices } from "./for-sale.js";

/** Here and not in Enrollment, because the price and the layout decide. */
@Injectable()
export class FreeCourses {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async take(userId: string, courseId: string) {
    await this.db.transaction(async (tx) => {
      await requireActiveUser(tx, userId);
      const [choice] = await readChoices(tx, userId, [courseId]);
      // Pressed twice: they have it, and that is what they wanted.
      if (choice?.owned) return;
      if (!choice?.course || !choice.isFree) throw new ApiError("COURSE_NOT_FOR_SALE");
      await grantFree(tx, userId, courseId, choice.course.terms);
    });
  }
}
