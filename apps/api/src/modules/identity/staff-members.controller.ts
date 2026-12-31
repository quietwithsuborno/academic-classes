import {
  type StaffContact,
  staffContactSchema,
  type StaffDetails,
  staffDetailsSchema,
  type StaffList,
  staffListSchema,
  type StaffLookup,
  type StaffLookupQuery,
  staffLookupQuerySchema,
  staffLookupSchema,
  type StaffSearch,
  staffSearchSchema,
  type UserParams,
  userParamsSchema,
} from "@academic-classes/contracts/staff";
import { Body, Controller, Get, HttpCode, Param, Put, Query } from "@nestjs/common";
import { CurrentUser, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { StaffDirectory } from "./staff-directory.js";
import { UserAdmin } from "./user-admin.js";

const user = { schema: userParamsSchema };

/** Not under "users": who may look up students must not see how to reach staff. */
@SuperAdminOnly()
@Controller("staff-members")
export class StaffMembersController {
  constructor(
    private readonly directory: StaffDirectory,
    private readonly admin: UserAdmin,
  ) {}

  @Answers(staffListSchema)
  @Get()
  list(@Query({ schema: staffSearchSchema }) query: StaffSearch): Promise<StaffList> {
    return this.directory.list(query);
  }

  /** Above ":id", or "lookup" would be read as an id. */
  @Answers(staffLookupSchema)
  @Get("lookup")
  lookup(
    @Query({ schema: staffLookupQuerySchema }) { email }: StaffLookupQuery,
  ): Promise<StaffLookup> {
    return this.directory.lookup(email);
  }

  @Answers(staffDetailsSchema)
  @Get(":id")
  details(@Param(user) { id }: UserParams): Promise<StaffDetails> {
    return this.directory.details(id);
  }

  @Put(":id/contact")
  @HttpCode(204)
  async setContact(
    @CurrentUser() actor: SignedInUser,
    @Param(user) { id }: UserParams,
    @Body({ schema: staffContactSchema }) contact: StaffContact,
  ) {
    await this.admin.setContact(actor.id, id, contact);
  }
}
