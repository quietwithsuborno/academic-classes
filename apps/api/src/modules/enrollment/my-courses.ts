import type { MyCourses } from "@academic-classes/contracts/enrollment";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { DATABASE } from "../../infrastructure/database.module.js";
import { courseCards } from "../catalog/index.js";
import { FileStore } from "../files/index.js";
import { heldCourses } from "./held-courses.js";

@Injectable()
export class MyCourseReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  async read(userId: string): Promise<MyCourses> {
    const held = await heldCourses(this.db, [userId]);
    const cards = await courseCards(
      this.db,
      this.fileStore,
      held.map(({ courseId }) => courseId),
    );
    return {
      courses: held.map(({ courseId, since, isOpen, lastDay }) => {
        const card = cards.get(courseId);
        // A course that was on the site is never deleted.
        if (!card) throw new Error(`Course ${courseId} is gone`);
        return { ...card, since, isOpen, lastDay };
      }),
    };
  }
}
