import { Module } from "@nestjs/common";
import { GoogleClient } from "./google/google-client.js";
import { GoogleLogin } from "./google/google-login.js";
import { GoogleController } from "./google/google.controller.js";
import { LoginAttempts } from "./login-attempts.js";

@Module({
  controllers: [GoogleController],
  providers: [GoogleClient, GoogleLogin, LoginAttempts],
})
export class IdentityModule {}
