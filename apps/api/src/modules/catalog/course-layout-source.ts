import type { Layout } from "@academic-classes/contracts/learning";
import type { Database } from "@academic-classes/db";
import { Injectable } from "@nestjs/common";

type Read = (db: Pick<Database, "select">, courseIds: string[]) => Promise<Map<string, Layout>>;

/**
 * The layout belongs to the syllabus, in the learning module. That module already depends on this
 * one, so it hands its answer over here instead of being imported.
 */
@Injectable()
export class CourseLayoutSource {
  read: Read = () => {
    throw new Error("The learning module has not said how to read the layouts");
  };
}
