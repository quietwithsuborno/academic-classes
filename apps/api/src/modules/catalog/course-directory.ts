import type {
  CourseDetails,
  CourseList,
  CourseListQuery,
} from "@academic-classes/contracts/catalog";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, ilike, lt, ne, or, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { containing } from "../../infrastructure/search.js";
import { FileStore } from "../files/index.js";
import { courseAccess, openCourses } from "./course-access.js";
import { missingForSite, readLists } from "./course-content.js";
import { CourseLayoutSource } from "./course-layout-source.js";
import { readDrafts } from "./course-drafts.js";
import { courses, grades } from "./schema.js";

const PAGE_SIZE = 60;

/** What staff can look up about courses. */
@Injectable()
export class CourseDirectory {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
    private readonly layouts: CourseLayoutSource,
  ) {}

  async list(user: SignedInUser, query: CourseListQuery): Promise<CourseList> {
    const { status, grade, search, after } = query;
    const { only } = await openCourses(this.db, user);
    const pattern = search === undefined ? undefined : containing(search);
    const rows = await this.db
      .select({
        id: courses.id,
        title: courses.title,
        slug: courses.slug,
        grade: { id: grades.id, name: grades.name },
        priceTaka: courses.priceTaka,
        status: courses.status,
        firstPublishedAt: courses.firstPublishedAt,
        updatedAt: courses.updatedAt,
      })
      .from(courses)
      .innerJoin(grades, eq(grades.id, courses.gradeId))
      .where(
        and(
          only,
          status ? eq(courses.status, status) : ne(courses.status, "discarded"),
          grade ? eq(courses.gradeId, grade) : undefined,
          pattern
            ? or(
                ilike(sql`${courses.title} ->> 'bn'`, pattern),
                ilike(sql`${courses.title} ->> 'en'`, pattern),
                ilike(courses.slug, pattern),
              )
            : undefined,
          // The ids are made in order of time.
          after ? lt(courses.id, after) : undefined,
        ),
      )
      .orderBy(desc(courses.id))
      .limit(PAGE_SIZE + 1);
    const shown = rows.slice(0, PAGE_SIZE);
    const layouts = await this.layouts.read(
      this.db,
      shown.map(({ id }) => id),
    );
    return {
      courses: shown.map((row) => ({
        ...row,
        layout: layouts.get(row.id) ?? 1,
        firstPublishedAt: row.firstPublishedAt?.toISOString() ?? null,
        updatedAt: row.updatedAt.toISOString(),
      })),
      more: rows.length > PAGE_SIZE,
    };
  }

  /** From one moment, so the text always belongs to the version number next to it. */
  details(user: SignedInUser, id: string): Promise<CourseDetails> {
    return this.db.transaction(
      async (tx) => {
        const access = await courseAccess(tx, user, id);
        const [row] = await tx
          .select({ course: courses, grade: { id: grades.id, name: grades.name } })
          .from(courses)
          .innerJoin(grades, eq(grades.id, courses.gradeId))
          .where(eq(courses.id, id));
        if (!row) throw new ApiError("NOT_FOUND");
        const { course, grade } = row;
        const { content, listing } = await readDrafts(tx, id);
        const waiting = access === "manage" ? listing.value : null;
        const images = await this.fileStore.views(tx, [course.imageFileId, waiting?.imageFileId]);
        const image = (fileId?: string | null) => (fileId && images.get(fileId)) || null;
        return {
          ...course,
          ...(await readLists(tx, id)),
          access,
          grade,
          image: image(course.imageFileId),
          drafts: {
            content: content.value,
            contentVersion: content.version,
            // A new price is not for a Teacher before it is on the site.
            listing: waiting,
            image: image(waiting?.imageFileId),
            listingVersion: listing.version,
          },
          missing: missingForSite(course),
          firstPublishedAt: course.firstPublishedAt?.toISOString() ?? null,
          createdAt: course.createdAt.toISOString(),
          updatedAt: course.updatedAt.toISOString(),
        };
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
}
