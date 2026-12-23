// For the commands in src/cli. Nothing here loads NestJS, so they start fast.
export { catalogMigrations } from "./migrations.js";
export {
  addSampleCourses,
  addSampleGrades,
  type SampleCourse,
  type SampleGrade,
} from "./sample-data.js";
