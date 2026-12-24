import type { paths } from "./schema";

// Admin-এর page-গুলোর তথ্যের ধরন, API-র নিজের schema থেকে (`pnpm api-client`)।

type GetPath = { [Path in keyof paths]: paths[Path] extends { get: { responses: { 200: unknown } } } ? Path : never }[keyof paths];
type Json<T> = T extends { content: { "application/json": infer Body } } ? Body : never;
type Answer<Path extends GetPath> = paths[Path] extends { get: { responses: { 200: infer Ok } } } ? Json<Ok> : never;

export type StaffCourse = Answer<"/api/v1/staff/courses/{id}">;
export type StaffCourseRow = Answer<"/api/v1/staff/courses">["courses"][number];
export type StaffOutline = Answer<"/api/v1/staff/courses/{id}/outline">;
export type StaffGrade = Answer<"/api/v1/staff/grades">["grades"][number];
export type StaffMentor = Answer<"/api/v1/staff/mentors">["mentors"][number];
export type CourseTeacher = Answer<"/api/v1/staff/courses/{id}/teachers">["teachers"][number];
export type StaffPerson = Answer<"/api/v1/users">["users"][number];
export type StoredImage = NonNullable<StaffCourse["image"]>;

type Numbers = "version" | "draftVersion";
/** একটা কোর্সের দুই ভাগ, যেভাবে save হয়: বর্ণনা (Teacher-ও বদলান) আর বাকিটা (শুধু Admin) */
export type CourseContent = Omit<
  Json<paths["/api/v1/staff/courses/{id}/content"]["put"]["requestBody"]>,
  Numbers
>;
export type CourseListing = Omit<
  Json<paths["/api/v1/staff/courses/{id}/listing"]["put"]["requestBody"]>,
  Numbers
>;
