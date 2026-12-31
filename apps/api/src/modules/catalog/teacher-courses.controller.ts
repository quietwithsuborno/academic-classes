import { type CoursesOfTeacher, coursesOfTeacherSchema } from "@academic-classes/contracts/catalog";
import { type UserParams, userParamsSchema } from "@academic-classes/contracts/staff";
import { Controller, Get, Param } from "@nestjs/common";
import { SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { CourseTeacherAdmin } from "./course-teachers.js";

@SuperAdminOnly()
@Controller("staff-members")
export class TeacherCoursesController {
  constructor(private readonly teachers: CourseTeacherAdmin) {}

  @Answers(coursesOfTeacherSchema)
  @Get(":id/courses")
  courses(@Param({ schema: userParamsSchema }) { id }: UserParams): Promise<CoursesOfTeacher> {
    return this.teachers.coursesOf(id);
  }
}
