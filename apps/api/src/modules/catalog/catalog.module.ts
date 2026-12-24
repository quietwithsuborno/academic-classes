import { Module } from "@nestjs/common";
import { FilesModule } from "../files/index.js";
import { CourseDirectory } from "./course-directory.js";
import { CourseEditor } from "./course-editor.js";
import { CourseTeacherAdmin } from "./course-teachers.js";
import { CoursesController } from "./courses.controller.js";
import { GradeAdmin } from "./grade-admin.js";
import { GradesController } from "./grades.controller.js";

@Module({
  imports: [FilesModule],
  controllers: [CoursesController, GradesController],
  providers: [CourseDirectory, CourseEditor, CourseTeacherAdmin, GradeAdmin],
})
export class CatalogModule {}
