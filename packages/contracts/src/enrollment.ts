import { z } from "zod";
import { fileSchema } from "./files.ts";
import { publicSyllabusSchema } from "./public.ts";
import { localizedTextSchema } from "./text.ts";

// The courses of the person who is logged in.

/** Body of POST /me/courses: only for a course that costs nothing. */
export const freeCourseRequestSchema = z.strictObject({ courseId: z.uuid() });
export type FreeCourseRequest = z.infer<typeof freeCourseRequestSchema>;

const myCourseSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: localizedTextSchema,
  grade: z.object({ slug: z.string(), name: localizedTextSchema }),
  image: fileSchema.omit({ id: true }),
  /** False: it left the site, but whoever has it keeps it. */
  onSite: z.boolean(),
  /** The first day this person had it. */
  since: z.iso.datetime(),
  /** The last day of access, in Dhaka. Empty: for ever, or it was taken back. */
  lastDay: z.iso.date().nullable(),
  /** Can be opened now. */
  isOpen: z.boolean(),
});
export type MyCourse = z.infer<typeof myCourseSchema>;

/** Answer of GET /me/courses, the newest first. With a course in it, open or not, someone is a student. */
export const myCoursesSchema = z.object({ courses: z.array(myCourseSchema) });
export type MyCourses = z.infer<typeof myCoursesSchema>;

/** Answer of GET /me/courses/:slug, for whoever has the course now. */
export const myCourseDetailsSchema = z.object({
  id: z.uuid(),
  /** The address of today, also when an old one was asked for. */
  slug: z.string(),
  title: localizedTextSchema,
  syllabus: publicSyllabusSchema,
});
export type MyCourseDetails = z.infer<typeof myCourseDetailsSchema>;
