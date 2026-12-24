import {
  type PublicCourseDetails,
  publicCourseDetailsSchema,
  type PublicCourses,
  publicCoursesSchema,
  type PublicGrades,
  publicGradesSchema,
  type SlugParams,
  slugParamsSchema,
} from "@academic-classes/contracts/public";
import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { PublicCourseReader } from "./public-courses.js";

@Public()
@Controller()
export class PublicCoursesController {
  constructor(private readonly reader: PublicCourseReader) {}

  @Answers(publicGradesSchema)
  @Get("grades")
  grades(): Promise<PublicGrades> {
    return this.reader.grades();
  }

  @Answers(publicCoursesSchema)
  @Get("courses")
  courses(): Promise<PublicCourses> {
    return this.reader.list();
  }

  @Answers(publicCourseDetailsSchema)
  @Get("courses/:slug")
  course(@Param({ schema: slugParamsSchema }) { slug }: SlugParams): Promise<PublicCourseDetails> {
    return this.reader.details(slug);
  }
}
