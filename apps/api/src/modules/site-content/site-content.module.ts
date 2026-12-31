import { Module } from "@nestjs/common";
import { AuditNames } from "../../infrastructure/audit-names.js";
import { FilesModule } from "../files/index.js";
import { MentorAdmin } from "./mentor-admin.js";
import { MentorDirectory } from "./mentor-directory.js";
import { MentorSubjectsController } from "./mentor-subjects.controller.js";
import { MentorSubjectAdmin } from "./mentor-subjects.js";
import { mentorNames } from "./mentors.js";
import { PublicSiteController } from "./public-site.controller.js";
import { PublicSiteReader } from "./public-site.js";
import { siteDraftControllers } from "./site-drafts.controller.js";
import { SiteDraftAdmin } from "./site-drafts.js";
import { StaffMentorsController } from "./staff-mentors.controller.js";

@Module({
  imports: [FilesModule],
  controllers: [
    PublicSiteController,
    StaffMentorsController,
    MentorSubjectsController,
    ...siteDraftControllers,
  ],
  providers: [PublicSiteReader, MentorDirectory, MentorAdmin, MentorSubjectAdmin, SiteDraftAdmin],
})
export class SiteContentModule {
  constructor(names: AuditNames) {
    names.add("mentor", mentorNames);
  }
}
