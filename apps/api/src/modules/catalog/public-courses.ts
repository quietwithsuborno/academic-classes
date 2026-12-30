import type {
  PublicCourseDetails,
  PublicCourses,
  PublicGrades,
} from "@academic-classes/contracts/public";
import type { Database } from "@academic-classes/db";
import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { ApiError } from "../../http/api-error.js";
import { DATABASE } from "../../infrastructure/database.module.js";
import { FileStore } from "../files/index.js";
import { readLists } from "./course-content.js";
import { courseMentors, courses, courseSlugs, grades } from "./schema.js";

const onSite = eq(courses.status, "published");

/** What everyone may know about courses. Nothing here reads the changes that wait. */
@Injectable()
export class PublicCourseReader {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly fileStore: FileStore,
  ) {}

  async grades(): Promise<PublicGrades> {
    const rows = await this.db
      .select()
      .from(grades)
      .where(eq(grades.isHidden, false))
      .orderBy(grades.position, grades.id);
    const icons = await this.fileStore.views(
      this.db,
      rows.map(({ iconFileId }) => iconFileId),
    );
    return {
      grades: rows.map((grade) => ({
        ...grade,
        icon: (grade.iconFileId && icons.get(grade.iconFileId)) || null,
      })),
    };
  }

  async list(): Promise<PublicCourses> {
    const rows = await this.rows();
    const mentorRows = await this.db
      .select({ courseId: courseMentors.courseId, mentorId: courseMentors.mentorId })
      .from(courseMentors)
      .innerJoin(courses, eq(courses.id, courseMentors.courseId))
      .where(onSite)
      .orderBy(courseMentors.courseId, courseMentors.position);
    const mentorsOf = Map.groupBy(mentorRows, ({ courseId }) => courseId);
    const images = await this.imagesOf(rows);
    return {
      courses: rows.map((course) => ({
        ...asCard(course, images),
        mentorIds: (mentorsOf.get(course.id) ?? []).map(({ mentorId }) => mentorId),
      })),
    };
  }

  /** Any address the course ever had will do. */
  async details(slug: string): Promise<PublicCourseDetails> {
    const [course] = await this.rows(slug);
    if (!course?.description) throw new ApiError("NOT_FOUND");
    const { description, overviewVideoId, display } = course;
    return {
      ...asCard(course, await this.imagesOf([course])),
      ...(await readLists(this.db, course.id)),
      description,
      overviewVideoId,
      display,
    };
  }

  private rows(slug?: string) {
    return this.db
      .select({
        ...getTableColumns(courses),
        grade: { slug: grades.slug, name: grades.name },
      })
      .from(courses)
      .innerJoin(grades, eq(grades.id, courses.gradeId))
      .where(and(onSite, slug === undefined ? undefined : hadAddress(this.db, slug)))
      .orderBy(courses.position, desc(courses.firstPublishedAt), courses.id);
  }

  private imagesOf(rows: { imageFileId: string | null }[]) {
    return this.fileStore.views(
      this.db,
      rows.map(({ imageFileId }) => imageFileId),
    );
  }
}

type Row = Awaited<ReturnType<PublicCourseReader["rows"]>>[number];
type Images = Awaited<ReturnType<FileStore["views"]>>;

function asCard({ id, slug, title, grade, priceTaka, imageFileId }: Row, images: Images) {
  const image = imageFileId && images.get(imageFileId);
  // The database lets no course on the site without these.
  if (slug === null || priceTaka === null || !image) throw new Error(`Course ${id} is incomplete`);
  return { id, slug, title, grade, priceTaka, image };
}

const hadAddress = (db: Pick<Database, "select">, slug: string) =>
  inArray(
    courses.id,
    db.select({ id: courseSlugs.courseId }).from(courseSlugs).where(eq(courseSlugs.slug, slug)),
  );

// For Learning, which has the rest of what the site shows of a course.

/** The course on the site that has, or once had, this address. */
export async function findPublicCourse(db: Pick<Database, "select">, slug: string) {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(onSite, hadAddress(db, slug)));
  return course;
}

/** Also a course that has left the site, for the people who have it. */
export async function findCourseByAddress(db: Pick<Database, "select">, slug: string) {
  const [course] = await db
    .select({ id: courses.id, slug: courses.slug, title: courses.title })
    .from(courses)
    .where(and(inArray(courses.status, ["published", "archived"]), hadAddress(db, slug)));
  return course;
}

/** How these courses look in a list, also the ones that have left the site. */
export async function courseCards(
  db: Pick<Database, "select">,
  fileStore: FileStore,
  ids: string[],
) {
  const rows = await db
    .select({
      ...getTableColumns(courses),
      grade: { slug: grades.slug, name: grades.name },
    })
    .from(courses)
    .innerJoin(grades, eq(grades.id, courses.gradeId))
    .where(inArray(courses.id, ids));
  const images = await fileStore.views(
    db,
    rows.map(({ imageFileId }) => imageFileId),
  );
  return new Map(
    rows.map((row) => [row.id, { ...asCard(row, images), onSite: row.status === "published" }]),
  );
}

export async function isOnSite(db: Pick<Database, "select">, courseId: string): Promise<boolean> {
  const rows = await db
    .select({ one: sql`1` })
    .from(courses)
    .where(and(eq(courses.id, courseId), onSite));
  return rows.length > 0;
}

export async function publicCourseIds(db: Pick<Database, "select">): Promise<string[]> {
  const rows = await db.select({ id: courses.id }).from(courses).where(onSite);
  return rows.map(({ id }) => id);
}
