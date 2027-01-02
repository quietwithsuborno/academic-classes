import { Global, Module } from "@nestjs/common";
import { Authenticator } from "../../http/authenticator.js";
import { AccountLogin } from "./account-login.js";
import { Accounts } from "./accounts.js";
import { DevicesController } from "./devices.controller.js";
import { GoogleClient } from "./google/google-client.js";
import { GoogleLogin } from "./google/google-login.js";
import { GoogleController } from "./google/google.controller.js";
import { IdentityCache } from "./identity-cache.js";
import { Invitations } from "./invitations.js";
import { LoginAttempts } from "./login-attempts.js";
import { MascotController } from "./mascot.controller.js";
import { PendingLogins } from "./pending-logins.js";
import { RegisteredDevices } from "./registered-devices.js";
import { SessionController } from "./session.controller.js";
import { Sessions } from "./sessions.js";
import { StaffDirectory } from "./staff-directory.js";
import { StaffMembersController } from "./staff-members.controller.js";
import { StaffController } from "./staff.controller.js";
import { StudentAccounts } from "./student-accounts.js";
import { UserAdmin } from "./user-admin.js";
import { UserDirectory } from "./user-directory.js";
import { UsersController } from "./users.controller.js";

/** Global because the guard on every route asks it who is logged in. */
@Global()
@Module({
  controllers: [
    DevicesController,
    GoogleController,
    MascotController,
    SessionController,
    StaffController,
    StaffMembersController,
    UsersController,
  ],
  providers: [
    AccountLogin,
    Accounts,
    GoogleClient,
    GoogleLogin,
    IdentityCache,
    Invitations,
    LoginAttempts,
    PendingLogins,
    RegisteredDevices,
    Sessions,
    StaffDirectory,
    StudentAccounts,
    UserAdmin,
    UserDirectory,
    { provide: Authenticator, useExisting: Sessions },
  ],
  exports: [Authenticator, StudentAccounts],
})
export class IdentityModule {}
