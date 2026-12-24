import { readFile } from "node:fs/promises";
import { auditLog, createDatabase, type FilePurpose, files } from "@academic-classes/db";
import { addSampleClasses, type SampleClass } from "@academic-classes/question-bank";
import { parseStorageEnv } from "../config/env.js";
import { connectStorage, writeImage } from "../infrastructure/storage-client.js";
import {
  addSampleCourses,
  addSampleGrades,
  type SampleCourse,
  type SampleGrade,
} from "../modules/catalog/setup.js";
import { prepareImage } from "../modules/files/setup.js";
import { addSampleSyllabus, type SampleSyllabus } from "../modules/learning/setup.js";
import {
  addSampleMentors,
  addSampleSite,
  type SampleMentor,
  type SampleSite,
} from "../modules/site-content/setup.js";

// Fills an empty local database with the sample classes, courses and mentors of the web app:
//   pnpm --filter api sample-data
// The courses keep the addresses of the web app's mock courses, because the buying and student
// pages still know them by those.

/** A picture of the web app, in public/mock. */
type Image = { source: string };
type Subject = SampleSyllabus["subjects"][number];
type SampleData = {
  grades: (Omit<SampleGrade, "qbClassId"> & Pick<SampleClass, "subjects">)[];
  courses: (Omit<SampleCourse, "gradeId" | "imageFileId" | "createdBy" | "mentorIds"> & {
    grade: string;
    image: Image;
    mentors: string[];
    layout: SampleSyllabus["layout"];
    subjects: (Omit<Subject, "subjectId"> & { subject: string })[];
  })[];
  mentorSubjects: { slug: string; name: SampleMentor["name"] }[];
  mentors: (Omit<SampleMentor, "photoFileId"> & { photo: Image })[];
  banners: (Omit<SampleSite["banners"][number], "fileId" | "courseId"> & {
    image: Image;
    course?: string;
  })[];
} & Omit<SampleSite, "banners">;

/** Stands for "nobody": no user has this id. */
const NOBODY = "00000000-0000-0000-0000-000000000000";

const isLocal = (url: string) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);

/** Only a database on this computer. A server's database is refused, whatever else is set. */
function localDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repo root.");
  if (!isLocal(url) || process.env.NODE_ENV === "production")
    throw new Error("Sample data is only for a database on your own computer.");
  return url;
}

function known<T>(map: Map<string, T>, key: string): T {
  const value = map.get(key);
  if (value === undefined) throw new Error(`The sample data has no "${key}"`);
  return value;
}

async function addSampleData(url: string) {
  const file = new URL("../../sample-data/site.json", import.meta.url);
  const data = JSON.parse(await readFile(file, "utf8")) as SampleData;
  const settings = parseStorageEnv(process.env);
  if (!isLocal(settings.STORAGE_ENDPOINT))
    throw new Error("Sample data is only for a storage on your own computer.");
  const storage = connectStorage(settings);
  const { db, close } = createDatabase({ url, onIdleError: () => {} });

  try {
    // All at once, and before the transaction, because drawing them takes the longest.
    const images = new Map(
      await Promise.all(
        [
          ...data.mentors.map(({ photo }) => ["mentorPhoto", photo.source] as const),
          ...data.courses.map(({ image }) => ["courseImage", image.source] as const),
          ...data.banners.map(({ image }) => ["banner", image.source] as const),
        ].map(async ([purpose, source]) => {
          const file = new URL(`../../../web/public/mock/${source}`, import.meta.url);
          const made = await prepareImage(await readFile(file), purpose);
          if (typeof made === "string") throw new Error(`${source} was refused: ${made}`);
          return [`${purpose}/${source}`, made] as const;
        }),
      ),
    );

    // One transaction, so a failure leaves nothing behind.
    await db.transaction(async (tx) => {
      const addImage = async (purpose: FilePurpose, name: string, image: Image) => {
        const { body, width, height } = known(images, `${purpose}/${image.source}`);
        // Always the same name, so running it again after a failure leaves nothing extra.
        const objectKey = `public/sample/${purpose}/${name}.webp`;
        await writeImage(storage, settings.STORAGE_BUCKET, objectKey, body);
        const [row] = await tx
          .insert(files)
          .values({
            purpose,
            objectKey,
            contentType: "image/webp",
            byteSize: body.length,
            width,
            height,
            status: "used",
            readyAt: new Date(),
            uploadedBy: NOBODY,
          })
          .returning({ id: files.id });
        if (!row) throw new Error("The image was not saved");
        return row.id;
      };

      const classes = await addSampleClasses(tx, data.grades);
      const grades = await addSampleGrades(
        tx,
        data.grades.map(({ slug, name, description, institution, hasGroups }) => ({
          slug,
          name,
          description,
          institution,
          hasGroups,
          qbClassId: known(classes, slug).id,
        })),
      );

      const mentorItems: SampleMentor[] = [];
      for (const { photo, ...mentor } of data.mentors)
        mentorItems.push({
          ...mentor,
          photoFileId: await addImage("mentorPhoto", mentor.slug, photo),
        });
      const mentors = await addSampleMentors(tx, data.mentorSubjects, mentorItems);

      const courseItems: SampleCourse[] = [];
      for (const course of data.courses)
        courseItems.push({
          slug: course.slug,
          title: course.title,
          description: course.description,
          priceTaka: course.priceTaka,
          overviewVideoId: course.overviewVideoId,
          features: course.features,
          faqs: course.faqs,
          gradeId: known(grades, course.grade),
          imageFileId: await addImage("courseImage", course.slug, course.image),
          createdBy: NOBODY,
          mentorIds: course.mentors.map((slug) => known(mentors, slug)),
        });
      const courses = await addSampleCourses(tx, courseItems);

      for (const { slug, grade, layout, subjects } of data.courses) {
        const qbClass = known(classes, grade);
        await addSampleSyllabus(tx, {
          courseId: known(courses, slug),
          qbClassId: qbClass.id,
          layout,
          subjects: subjects.map(({ subject, chapters }) => ({
            subjectId: known(qbClass.subjects, subject),
            chapters,
          })),
        });
      }

      const banners: SampleSite["banners"] = [];
      for (const [index, { image, course, ...banner }] of data.banners.entries())
        banners.push({
          ...banner,
          fileId: await addImage("banner", String(index + 1), image),
          courseId: course ? known(courses, course) : null,
        });
      await addSampleSite(tx, {
        banners,
        faqs: data.faqs,
        policies: data.policies,
        hero: data.hero,
      });

      await tx.insert(auditLog).values({
        action: "sampleData.added",
        targetType: "site",
        targetId: "sample",
        details: { courses: courses.size, mentors: mentors.size },
      });
    });
    console.log(`Added ${data.courses.length} sample courses and ${data.mentors.length} mentors.`);
  } finally {
    storage.destroy();
    await close();
  }
}

/** A class with this name or address is there already. */
const isFilled = (error: unknown) =>
  error instanceof Error &&
  ["classes_name_idx", "grades_slug_key"].includes(
    (error.cause as { constraint?: string } | undefined)?.constraint ?? "",
  );

try {
  await addSampleData(localDatabaseUrl());
} catch (error) {
  console.error(
    isFilled(error)
      ? "This database already has these classes. Nothing was added."
      : error instanceof Error
        ? error.message
        : error,
  );
  process.exitCode = 1;
}
