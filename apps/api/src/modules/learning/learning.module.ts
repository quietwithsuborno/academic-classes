import { Module } from "@nestjs/common";
import { ClassChanger } from "./class-changer.js";
import { CoursePublisher } from "./course-publisher.js";
import { SyllabusController } from "./syllabus.controller.js";
import { SyllabusEditor } from "./syllabus-editor.js";
import { SyllabusReader } from "./syllabus-reader.js";
import { YoutubeClient } from "./youtube-client.js";
import { YoutubeController } from "./youtube.controller.js";

@Module({
  controllers: [SyllabusController, YoutubeController],
  providers: [ClassChanger, CoursePublisher, SyllabusEditor, SyllabusReader, YoutubeClient],
})
export class LearningModule {}
