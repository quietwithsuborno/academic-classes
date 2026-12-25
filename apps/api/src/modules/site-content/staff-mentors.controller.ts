import {
  type MentorAccounts,
  mentorAccountsSchema,
  type MentorDraftRequest,
  mentorDraftRequestSchema,
  type MentorVersions,
  mentorVersionsSchema,
  type NewMentor,
  newMentorSchema,
  type OrderRequest,
  orderRequestSchema,
  type SiteItemParams,
  siteItemParamsSchema,
  type StaffMentor,
  staffMentorSchema,
  type StaffMentors,
  staffMentorsSchema,
} from "@academic-classes/contracts/site";
import { Body, Controller, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { MentorAdmin } from "./mentor-admin.js";
import { MentorDirectory } from "./mentor-directory.js";

const mentor = { schema: siteItemParamsSchema };

@RequirePermission("site.edit")
@Controller("staff")
export class StaffMentorsController {
  constructor(
    private readonly directory: MentorDirectory,
    private readonly admin: MentorAdmin,
  ) {}

  /** Who runs courses picks mentors from this list too. */
  @RequirePermission("site.edit", "catalog.manageCourses")
  @Answers(staffMentorsSchema)
  @Get("mentors")
  list(): Promise<StaffMentors> {
    return this.directory.list();
  }

  @Answers(mentorAccountsSchema)
  @Get("mentor-accounts")
  accounts(): Promise<MentorAccounts> {
    return this.admin.accounts();
  }

  @Answers(staffMentorSchema)
  @Post("mentors")
  @HttpCode(200)
  async create(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newMentorSchema }) request: NewMentor,
  ): Promise<StaffMentor> {
    return this.admin.read(await this.admin.create(user.id, request));
  }

  // Before "mentors/:id", or "order" would be taken for an id.
  @Answers(staffMentorsSchema)
  @Put("mentors/order")
  async order(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: orderRequestSchema }) { ids }: OrderRequest,
  ): Promise<StaffMentors> {
    await this.admin.order(user.id, ids);
    return this.directory.list();
  }

  @Answers(staffMentorSchema)
  @Get("mentors/:id")
  read(@Param(mentor) { id }: SiteItemParams): Promise<StaffMentor> {
    return this.admin.read(id);
  }

  @Answers(staffMentorSchema)
  @Put("mentors/:id")
  async saveDraft(
    @CurrentUser() user: SignedInUser,
    @Param(mentor) { id }: SiteItemParams,
    @Body({ schema: mentorDraftRequestSchema }) request: MentorDraftRequest,
  ): Promise<StaffMentor> {
    await this.admin.saveDraft(user.id, id, request);
    return this.admin.read(id);
  }

  @Answers(staffMentorSchema)
  @Post("mentors/:id/apply")
  @HttpCode(200)
  async apply(
    @CurrentUser() user: SignedInUser,
    @Param(mentor) { id }: SiteItemParams,
    @Body({ schema: mentorVersionsSchema }) versions: MentorVersions,
  ): Promise<StaffMentor> {
    await this.admin.apply(user.id, id, versions);
    return this.admin.read(id);
  }

  @Answers(staffMentorSchema)
  @Post("mentors/:id/reset")
  @HttpCode(200)
  async reset(
    @CurrentUser() user: SignedInUser,
    @Param(mentor) { id }: SiteItemParams,
    @Body({ schema: mentorVersionsSchema }) versions: MentorVersions,
  ): Promise<StaffMentor> {
    await this.admin.reset(user.id, id, versions);
    return this.admin.read(id);
  }
}
