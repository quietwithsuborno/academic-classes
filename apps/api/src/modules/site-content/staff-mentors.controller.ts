import { type StaffMentors, staffMentorsSchema } from "@academic-classes/contracts/site";
import { Controller, Get } from "@nestjs/common";
import { RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { MentorDirectory } from "./mentor-directory.js";

@Controller("staff/mentors")
export class StaffMentorsController {
  constructor(private readonly directory: MentorDirectory) {}

  /** Who runs courses picks mentors from this list too. */
  @RequirePermission("site.edit", "catalog.manageCourses")
  @Answers(staffMentorsSchema)
  @Get()
  list(): Promise<StaffMentors> {
    return this.directory.list();
  }
}
