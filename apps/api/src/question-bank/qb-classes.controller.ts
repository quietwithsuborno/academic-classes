import {
  type NewQbItem,
  newQbItemSchema,
  type NewQbSubjectRequest,
  newQbSubjectRequestSchema,
  type QbActor,
  type QbClassList,
  qbClassListSchema,
  type QbItemParams,
  qbItemParamsSchema,
  type QbNameRequest,
  qbNameRequestSchema,
  qbPermissions,
  type QbSubjectOrderRequest,
  qbSubjectOrderRequestSchema,
  type QuestionBank,
} from "@academic-classes/contracts/question-bank";
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../http/access.js";
import { Answers } from "../http/answers.js";
import type { SignedInUser } from "../http/authenticator.js";
import { QUESTION_BANK } from "../infrastructure/question-bank.js";

const item = { schema: qbItemParamsSchema };
const name = { schema: qbNameRequestSchema };

const toActor = ({ id, permissions }: SignedInUser): QbActor => ({
  userId: id,
  permissions: new Set(qbPermissions.filter((permission) => permissions.has(permission))),
});

/** The one list of classes and subjects, for courses and for questions. */
@RequirePermission("qb.topics")
@Controller("staff/qb")
export class QbClassesController {
  constructor(@Inject(QUESTION_BANK) private readonly questionBank: QuestionBank) {}

  @RequirePermission("qb.topics", "catalog.manageCourses")
  @Answers(qbClassListSchema)
  @Get("classes")
  list(): Promise<QbClassList> {
    return this.questionBank.classesAndSubjects();
  }

  @Answers(newQbItemSchema)
  @Post("classes")
  @HttpCode(200)
  addClass(
    @CurrentUser() user: SignedInUser,
    @Body(name) request: QbNameRequest,
  ): Promise<NewQbItem> {
    return this.questionBank.addClass(toActor(user), request.name);
  }

  @Put("classes/:id")
  @HttpCode(204)
  async renameClass(
    @CurrentUser() user: SignedInUser,
    @Param(item) { id }: QbItemParams,
    @Body(name) request: QbNameRequest,
  ) {
    await this.questionBank.rename(toActor(user), "class", id, request.name);
  }

  @Post("classes/:id/archive")
  @HttpCode(204)
  async archiveClass(@CurrentUser() user: SignedInUser, @Param(item) { id }: QbItemParams) {
    await this.questionBank.archive(toActor(user), "class", id);
  }

  @Answers(newQbItemSchema)
  @Post("subjects")
  @HttpCode(200)
  addSubject(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newQbSubjectRequestSchema }) request: NewQbSubjectRequest,
  ): Promise<NewQbItem> {
    return this.questionBank.addSubject(toActor(user), request);
  }

  @Put("subjects/order")
  @HttpCode(204)
  async orderSubjects(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: qbSubjectOrderRequestSchema }) request: QbSubjectOrderRequest,
  ) {
    await this.questionBank.orderSubjects(toActor(user), request);
  }

  @Put("subjects/:id")
  @HttpCode(204)
  async renameSubject(
    @CurrentUser() user: SignedInUser,
    @Param(item) { id }: QbItemParams,
    @Body(name) request: QbNameRequest,
  ) {
    await this.questionBank.rename(toActor(user), "subject", id, request.name);
  }

  @Post("subjects/:id/archive")
  @HttpCode(204)
  async archiveSubject(@CurrentUser() user: SignedInUser, @Param(item) { id }: QbItemParams) {
    await this.questionBank.archive(toActor(user), "subject", id);
  }
}
