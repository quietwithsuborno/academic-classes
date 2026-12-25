import {
  type MentorSubjects,
  mentorSubjectsSchema,
  type NewMentorSubject,
  newMentorSubjectSchema,
  type OrderRequest,
  orderRequestSchema,
  type SiteItemParams,
  siteItemParamsSchema,
} from "@academic-classes/contracts/site";
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { MentorSubjectAdmin } from "./mentor-subjects.js";

/** Every change answers with the whole list: it is short, and the page shows all of it. */
@RequirePermission("site.edit")
@Controller("staff/mentor-subjects")
export class MentorSubjectsController {
  constructor(private readonly admin: MentorSubjectAdmin) {}

  @Answers(mentorSubjectsSchema)
  @Get()
  list(): Promise<MentorSubjects> {
    return this.admin.list();
  }

  @Answers(mentorSubjectsSchema)
  @Post()
  @HttpCode(200)
  async create(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newMentorSubjectSchema }) request: NewMentorSubject,
  ): Promise<MentorSubjects> {
    await this.admin.create(user.id, request);
    return this.admin.list();
  }

  @Answers(mentorSubjectsSchema)
  @Put("order")
  async order(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: orderRequestSchema }) { ids }: OrderRequest,
  ): Promise<MentorSubjects> {
    await this.admin.order(user.id, ids);
    return this.admin.list();
  }

  @Answers(mentorSubjectsSchema)
  @Delete(":id")
  async remove(
    @CurrentUser() user: SignedInUser,
    @Param({ schema: siteItemParamsSchema }) { id }: SiteItemParams,
  ): Promise<MentorSubjects> {
    await this.admin.remove(user.id, id);
    return this.admin.list();
  }
}
