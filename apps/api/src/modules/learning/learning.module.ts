import { Module } from "@nestjs/common";
import { FilesModule } from "../files/index.js";
import { ClassChanger } from "./class-changer.js";
import { CourseCopier } from "./course-copier.js";
import { CoursePublisher } from "./course-publisher.js";
import { PublicSyllabusController } from "./public-syllabus.controller.js";
import { PublicSyllabusReader } from "./public-syllabus.js";
import { SubjectUsageController } from "./subject-usage.controller.js";
import { SyllabusController } from "./syllabus.controller.js";
import { SyllabusEditor } from "./syllabus-editor.js";
import { SyllabusReader } from "./syllabus-reader.js";
import { YoutubeClient } from "./youtube-client.js";
import { YoutubeController } from "./youtube.controller.js";

@Module({
  imports: [FilesModule],
  controllers: [PublicSyllabusController, SubjectUsageController, SyllabusController, YoutubeController],
  providers: [ClassChanger, CourseCopier, CoursePublisher, PublicSyllabusReader, SyllabusEditor, SyllabusReader, YoutubeClient],
})
export class LearningModule {}
