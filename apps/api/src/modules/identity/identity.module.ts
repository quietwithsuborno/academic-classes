import { Global, Module } from "@nestjs/common";
import { Authenticator } from "../../http/authenticator.js";
import { AccountLogin } from "./account-login.js";
import { Accounts } from "./accounts.js";
import { GoogleClient } from "./google/google-client.js";
import { GoogleLogin } from "./google/google-login.js";
import { GoogleController } from "./google/google.controller.js";
import { IdentityCache } from "./identity-cache.js";
import { LoginAttempts } from "./login-attempts.js";
import { SessionController } from "./session.controller.js";
import { Sessions } from "./sessions.js";

/** Global because the guard on every route asks it who is logged in. */
@Global()
@Module({
  controllers: [GoogleController, SessionController],
  providers: [
    AccountLogin,
    Accounts,
    GoogleClient,
    GoogleLogin,
    IdentityCache,
    LoginAttempts,
    Sessions,
    { provide: Authenticator, useExisting: Sessions },
  ],
  exports: [Authenticator],
})
export class IdentityModule {}
