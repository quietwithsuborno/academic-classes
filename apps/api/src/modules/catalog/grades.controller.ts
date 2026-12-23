import {
  type CourseParams,
  courseParamsSchema,
  type GradeDraftRequest,
  gradeDraftRequestSchema,
  type GradeList,
  gradeListSchema,
  type GradeVersions,
  gradeVersionsSchema,
  type NewGradeRequest,
  newGradeRequestSchema,
} from "@academic-classes/contracts/catalog";
import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { GradeAdmin } from "./grade-admin.js";

const grade = { schema: courseParamsSchema };

/** Every change answers with the whole list: it is short, and the page shows all of it. */
@RequirePermission("catalog.manageCourses")
@Controller("staff/grades")
export class GradesController {
  constructor(private readonly admin: GradeAdmin) {}

  @Answers(gradeListSchema)
  @Get()
  list(): Promise<GradeList> {
    return this.admin.list();
  }

  @Answers(gradeListSchema)
  @Post()
  @HttpCode(200)
  async create(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newGradeRequestSchema }) request: NewGradeRequest,
  ): Promise<GradeList> {
    await this.admin.create(user.id, request);
    return this.admin.list();
  }

  @Answers(gradeListSchema)
  @Put(":id")
  async saveDraft(
    @CurrentUser() user: SignedInUser,
    @Param(grade) { id }: CourseParams,
    @Body({ schema: gradeDraftRequestSchema }) request: GradeDraftRequest,
  ): Promise<GradeList> {
    await this.admin.saveDraft(user.id, id, request);
    return this.admin.list();
  }

  @Answers(gradeListSchema)
  @Post(":id/apply")
  @HttpCode(200)
  async apply(
    @CurrentUser() user: SignedInUser,
    @Param(grade) { id }: CourseParams,
    @Body({ schema: gradeVersionsSchema }) versions: GradeVersions,
  ): Promise<GradeList> {
    await this.admin.apply(user.id, id, versions);
    return this.admin.list();
  }

  @Answers(gradeListSchema)
  @Post(":id/reset")
  @HttpCode(200)
  async reset(
    @CurrentUser() user: SignedInUser,
    @Param(grade) { id }: CourseParams,
    @Body({ schema: gradeVersionsSchema }) versions: GradeVersions,
  ): Promise<GradeList> {
    await this.admin.reset(user.id, id, versions);
    return this.admin.list();
  }
}
