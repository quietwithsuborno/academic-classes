import { type MyCourses, myCoursesSchema } from "@academic-classes/contracts/enrollment";
import { Controller, Get } from "@nestjs/common";
import { CurrentUser, LoggedIn } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { MyCourseReader } from "./my-courses.js";

@LoggedIn()
@Controller("me/courses")
export class MyCoursesController {
  constructor(private readonly reader: MyCourseReader) {}

  @Answers(myCoursesSchema)
  @Get()
  read(@CurrentUser() user: SignedInUser): Promise<MyCourses> {
    return this.reader.read(user.id);
  }
}
