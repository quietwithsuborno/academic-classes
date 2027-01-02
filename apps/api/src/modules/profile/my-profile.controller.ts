import {
  type MyProfile,
  type MyProfileRequest,
  myProfileRequestSchema,
  myProfileSchema,
} from "@academic-classes/contracts/profile";
import { Body, Controller, Get, HttpCode, Put } from "@nestjs/common";
import { CurrentUser, LoggedIn } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { StudentProfiles } from "./student-profiles.js";

@LoggedIn()
@Controller("me/profile")
export class MyProfileController {
  constructor(private readonly profiles: StudentProfiles) {}

  @Answers(myProfileSchema)
  @Get()
  read(@CurrentUser() user: SignedInUser): Promise<MyProfile> {
    return this.profiles.mine(user.id);
  }

  @Put()
  @HttpCode(204)
  async save(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: myProfileRequestSchema }) request: MyProfileRequest,
  ) {
    await this.profiles.save(user.id, request);
  }
}
