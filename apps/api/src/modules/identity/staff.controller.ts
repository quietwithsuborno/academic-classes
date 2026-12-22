import {
  type AuditLog,
  type AuditLogQuery,
  auditLogQuerySchema,
  auditLogSchema,
  type InvitationList,
  invitationListSchema,
  type InvitationRequest,
  invitationRequestSchema,
  type UserParams,
  userParamsSchema,
} from "@academic-classes/contracts/staff";
import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { CurrentUser, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { Invitations } from "./invitations.js";
import { UserDirectory } from "./user-directory.js";

@SuperAdminOnly()
@Controller()
export class StaffController {
  constructor(
    private readonly invitations: Invitations,
    private readonly directory: UserDirectory,
  ) {}

  @Answers(invitationListSchema)
  @Get("staff-invitations")
  list(): Promise<InvitationList> {
    return this.invitations.list();
  }

  @Post("staff-invitations")
  @HttpCode(204)
  async invite(
    @CurrentUser() actor: SignedInUser,
    @Body({ schema: invitationRequestSchema }) request: InvitationRequest,
  ) {
    await this.invitations.invite(actor.id, request);
  }

  @Post("staff-invitations/:id/cancel")
  @HttpCode(204)
  async cancel(
    @CurrentUser() actor: SignedInUser,
    @Param({ schema: userParamsSchema }) { id }: UserParams,
  ) {
    await this.invitations.cancel(actor.id, id);
  }

  @Answers(auditLogSchema)
  @Get("audit-log")
  auditLog(@Query({ schema: auditLogQuerySchema }) query: AuditLogQuery): Promise<AuditLog> {
    return this.directory.auditLog(query);
  }
}
