import {
  type CourseContentRequest,
  courseContentRequestSchema,
  type CourseDetails,
  courseDetailsSchema,
  type CourseList,
  type CourseListingRequest,
  courseListingRequestSchema,
  type CourseListQuery,
  courseListQuerySchema,
  courseListSchema,
  type CourseParams,
  courseParamsSchema,
  type CourseSaved,
  courseSavedSchema,
  type CourseTeacherParams,
  courseTeacherParamsSchema,
  type CourseTeachers,
  courseTeachersSchema,
  type NewCourse,
  type NewCourseRequest,
  newCourseRequestSchema,
  newCourseSchema,
  type RestoreCourseRequest,
  restoreCourseRequestSchema,
  type Version,
  versionRequestSchema,
  versionSchema,
} from "@academic-classes/contracts/catalog";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { CurrentUser, RequirePermission, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { CourseDirectory } from "./course-directory.js";
import { CourseEditor } from "./course-editor.js";
import { CourseTeacherAdmin } from "./course-teachers.js";

const course = { schema: courseParamsSchema };
const versionOnly = { schema: versionRequestSchema };

/** With "catalog.editOwnCourse" alone, only the assigned courses exist. The services check that. */
@Controller("staff/courses")
export class CoursesController {
  constructor(
    private readonly directory: CourseDirectory,
    private readonly editor: CourseEditor,
    private readonly teachers: CourseTeacherAdmin,
  ) {}

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(courseListSchema)
  @Get()
  list(
    @CurrentUser() user: SignedInUser,
    @Query({ schema: courseListQuerySchema }) query: CourseListQuery,
  ): Promise<CourseList> {
    return this.directory.list(user, query);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(courseDetailsSchema)
  @Get(":id")
  details(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
  ): Promise<CourseDetails> {
    return this.directory.details(user, id);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(newCourseSchema)
  @Post()
  @HttpCode(200)
  create(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newCourseRequestSchema }) request: NewCourseRequest,
  ): Promise<NewCourse> {
    return this.editor.create(user.id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(courseSavedSchema)
  @Put(":id/content")
  saveContent(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: courseContentRequestSchema }) request: CourseContentRequest,
  ): Promise<CourseSaved> {
    return this.editor.saveContent(user, id, request);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(courseSavedSchema)
  @Put(":id/listing")
  saveListing(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: courseListingRequestSchema }) request: CourseListingRequest,
  ): Promise<CourseSaved> {
    return this.editor.saveListing(user.id, id, request);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Post(":id/publish")
  @HttpCode(200)
  publish(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.publish(user.id, id, version);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Post(":id/archive")
  @HttpCode(200)
  archive(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.archive(user.id, id, version);
  }

  @RequirePermission("catalog.deleteCourses")
  @Answers(versionSchema)
  @Post(":id/discard")
  @HttpCode(200)
  discard(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.discard(user.id, id, version);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Post(":id/restore")
  @HttpCode(200)
  restore(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: restoreCourseRequestSchema }) request: RestoreCourseRequest,
  ): Promise<Version> {
    return this.editor.restore(user.id, id, request);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(courseTeachersSchema)
  @Get(":id/teachers")
  listTeachers(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
  ): Promise<CourseTeachers> {
    return this.teachers.list(user, id);
  }

  @SuperAdminOnly()
  @Answers(versionSchema)
  @Put(":id/teachers/:userId")
  assignTeacher(
    @CurrentUser() actor: SignedInUser,
    @Param({ schema: courseTeacherParamsSchema }) { id, userId }: CourseTeacherParams,
  ): Promise<Version> {
    return this.teachers.assign(actor.id, id, userId);
  }

  @SuperAdminOnly()
  @Delete(":id/teachers/:userId")
  @HttpCode(204)
  async removeTeacher(
    @CurrentUser() actor: SignedInUser,
    @Param({ schema: courseTeacherParamsSchema }) { id, userId }: CourseTeacherParams,
  ) {
    await this.teachers.remove(actor.id, id, userId);
  }
}
