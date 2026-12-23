import { readFile } from "node:fs/promises";
import { auditLog, createDatabase, type FilePurpose, files } from "@academic-classes/db";
import { addSampleClasses, type SampleClass } from "@academic-classes/question-bank";
import {
  addSampleCourses,
  addSampleGrades,
  type SampleCourse,
  type SampleGrade,
} from "../modules/catalog/index.js";
import { addSampleSyllabus, type SampleSyllabus } from "../modules/learning/index.js";
import {
  addSampleMentors,
  addSampleSite,
  type SampleMentor,
  type SampleSite,
} from "../modules/site-content/index.js";

// Fills an empty local database with the sample classes, courses and mentors of the web app:
//   pnpm --filter api sample-data
// The courses keep the addresses of the web app's mock courses, because the buying and student
// pages still know them by those.

type Image = { source: string; byteSize: number; width: number; height: number };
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

/** Only a database on this computer. A server's database is refused, whatever else is set. */
function localDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repo root.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  if (!local || process.env.NODE_ENV === "production")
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
  const { db, close } = createDatabase({ url, onIdleError: () => {} });

  try {
    // One transaction, so a failure leaves nothing behind.
    await db.transaction(async (tx) => {
      const addImage = async (purpose: FilePurpose, name: string, image: Image) => {
        const { source, ...size } = image;
        const [row] = await tx
          .insert(files)
          .values({
            ...size,
            purpose,
            objectKey: `sample/${purpose}/${name}/${source}`,
            contentType: "image/jpeg",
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
