import { Module } from "@nestjs/common";
import { FilesModule } from "../files/index.js";
import { MyCoursesController } from "./my-courses.controller.js";
import { MyCourseReader } from "./my-courses.js";

@Module({
  imports: [FilesModule],
  controllers: [MyCoursesController],
  providers: [MyCourseReader],
})
export class EnrollmentModule {}
