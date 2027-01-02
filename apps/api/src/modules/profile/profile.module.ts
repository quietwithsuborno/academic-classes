import { Module } from "@nestjs/common";
import { MyProfileController } from "./my-profile.controller.js";
import { StudentDirectory } from "./student-directory.js";
import { StudentProfiles } from "./student-profiles.js";
import { StudentsController } from "./students.controller.js";

// IdentityModule is global, so StudentAccounts is there without an import.
@Module({
  controllers: [MyProfileController, StudentsController],
  providers: [StudentDirectory, StudentProfiles],
})
export class ProfileModule {}
