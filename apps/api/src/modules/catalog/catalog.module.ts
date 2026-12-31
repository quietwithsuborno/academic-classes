import { Module } from "@nestjs/common";
import { AuditNames } from "../../infrastructure/audit-names.js";
import { FilesModule } from "../files/index.js";
import { CourseDirectory } from "./course-directory.js";
import { CourseEditor } from "./course-editor.js";
import { CourseLayoutSource } from "./course-layout-source.js";
import { nameCoursesInAuditLog } from "./course-names.js";
import { CourseTeacherAdmin } from "./course-teachers.js";
import { CoursesController } from "./courses.controller.js";
import { GradeAdmin } from "./grade-admin.js";
import { GradesController } from "./grades.controller.js";
import { PublicCoursesController } from "./public-courses.controller.js";
import { PublicCourseReader } from "./public-courses.js";
import { TeacherCoursesController } from "./teacher-courses.controller.js";

@Module({
  imports: [FilesModule],
  controllers: [CoursesController, GradesController, PublicCoursesController, TeacherCoursesController],
  providers: [
    CourseDirectory,
    CourseEditor,
    CourseLayoutSource,
    CourseTeacherAdmin,
    GradeAdmin,
    PublicCourseReader,
  ],
  exports: [CourseLayoutSource],
})
export class CatalogModule {
  constructor(names: AuditNames) {
    nameCoursesInAuditLog(names);
  }
}
