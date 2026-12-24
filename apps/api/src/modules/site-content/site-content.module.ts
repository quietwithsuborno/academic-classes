import { Module } from "@nestjs/common";
import { FilesModule } from "../files/index.js";
import { MentorDirectory } from "./mentor-directory.js";
import { PublicSiteController } from "./public-site.controller.js";
import { PublicSiteReader } from "./public-site.js";
import { StaffMentorsController } from "./staff-mentors.controller.js";

@Module({
  imports: [FilesModule],
  controllers: [PublicSiteController, StaffMentorsController],
  providers: [PublicSiteReader, MentorDirectory],
})
export class SiteContentModule {}
