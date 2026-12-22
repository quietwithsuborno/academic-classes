import {
  type DeviceChangesRequest,
  deviceChangesRequestSchema,
  type PermissionParams,
  permissionParamsSchema,
  type PermissionRequest,
  permissionRequestSchema,
  type StaffRoleRequest,
  staffRoleRequestSchema,
  type SuspensionRequest,
  suspensionRequestSchema,
  type UserDetails,
  userDetailsSchema,
  type UserList,
  userListSchema,
  type UserParams,
  userParamsSchema,
  type UserSearch,
  userSearchSchema,
} from "@academic-classes/contracts/staff";
import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission, SuperAdminOnly } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { UserAdmin } from "./user-admin.js";
import { UserDirectory } from "./user-directory.js";

const user = { schema: userParamsSchema };

@Controller("users")
export class UsersController {
  constructor(
    private readonly directory: UserDirectory,
    private readonly admin: UserAdmin,
  ) {}

  @RequirePermission("identity.manageUsers")
  @Answers(userListSchema)
  @Get()
  search(@Query({ schema: userSearchSchema }) { search }: UserSearch): Promise<UserList> {
    return this.directory.search(search);
  }

  @RequirePermission("identity.manageUsers")
  @Answers(userDetailsSchema)
  @Get(":id")
  details(@Param(user) { id }: UserParams): Promise<UserDetails> {
    return this.directory.details(id);
  }

  @RequirePermission("identity.manageUsers")
  @Post(":id/suspend")
  @HttpCode(204)
  async suspend(
    @CurrentUser() actor: SignedInUser,
    @Param(user) { id }: UserParams,
    @Body({ schema: suspensionRequestSchema }) { reason }: SuspensionRequest,
  ) {
    await this.admin.setSuspended(actor.id, id, true, reason);
  }

  @RequirePermission("identity.manageUsers")
  @Post(":id/unsuspend")
  @HttpCode(204)
  async unsuspend(
    @CurrentUser() actor: SignedInUser,
    @Param(user) { id }: UserParams,
    @Body({ schema: suspensionRequestSchema }) { reason }: SuspensionRequest,
  ) {
    await this.admin.setSuspended(actor.id, id, false, reason);
  }

  @SuperAdminOnly()
  @Put(":id/staff-role")
  @HttpCode(204)
  async setStaffRole(
    @CurrentUser() actor: SignedInUser,
    @Param(user) { id }: UserParams,
    @Body({ schema: staffRoleRequestSchema }) { role }: StaffRoleRequest,
  ) {
    await this.admin.setStaffRole(actor.id, id, role);
  }

  @SuperAdminOnly()
  @Put(":id/permissions/:permission")
  @HttpCode(204)
  async setPermission(
    @CurrentUser() actor: SignedInUser,
    @Param({ schema: permissionParamsSchema }) { id, permission }: PermissionParams,
    @Body({ schema: permissionRequestSchema }) { setting }: PermissionRequest,
  ) {
    await this.admin.setPermission(actor.id, id, permission, setting);
  }

  @SuperAdminOnly()
  @Post(":id/device-changes")
  @HttpCode(204)
  async grantDeviceChanges(
    @CurrentUser() actor: SignedInUser,
    @Param(user) { id }: UserParams,
    @Body({ schema: deviceChangesRequestSchema }) request: DeviceChangesRequest,
  ) {
    await this.admin.grantDeviceChanges(actor.id, id, request);
  }
}
