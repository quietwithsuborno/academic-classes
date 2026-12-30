import { type MyCourseDetails, myCourseDetailsSchema } from "@academic-classes/contracts/enrollment";
import {
  type CourseTotals,
  courseTotalsSchema,
  type LectureVideo,
  type LectureVideoParams,
  lectureVideoParamsSchema,
  lectureVideoSchema,
  type PublicSyllabus,
  publicSyllabusSchema,
  type SlugParams,
  slugParamsSchema,
} from "@academic-classes/contracts/public";
import { Controller, Get, Param } from "@nestjs/common";
import { CurrentUser, LoggedIn, Public } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { RateLimitPerPerson } from "../../http/rate-limit.guard.js";
import { PublicSyllabusReader } from "./public-syllabus.js";

@Controller()
export class PublicSyllabusController {
  constructor(private readonly reader: PublicSyllabusReader) {}

  @Public()
  @Answers(publicSyllabusSchema)
  @Get("courses/:slug/syllabus")
  syllabus(@Param({ schema: slugParamsSchema }) { slug }: SlugParams): Promise<PublicSyllabus> {
    return this.reader.read(slug);
  }

  @Public()
  @Answers(courseTotalsSchema)
  @Get("course-totals")
  totals(): Promise<CourseTotals> {
    return this.reader.totals();
  }

  @LoggedIn()
  @RateLimitPerPerson(60)
  @Answers(lectureVideoSchema)
  @Get("lectures/:id/video")
  video(
    @CurrentUser() user: SignedInUser,
    @Param({ schema: lectureVideoParamsSchema }) { id }: LectureVideoParams,
  ): Promise<LectureVideo> {
    return this.reader.video(user.id, id);
  }

  @LoggedIn()
  @Answers(myCourseDetailsSchema)
  @Get("me/courses/:slug")
  ownCourse(
    @CurrentUser() user: SignedInUser,
    @Param({ schema: slugParamsSchema }) { slug }: SlugParams,
  ): Promise<MyCourseDetails> {
    return this.reader.readOwn(user.id, slug);
  }
}
