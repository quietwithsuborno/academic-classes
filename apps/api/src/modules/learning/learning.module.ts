import { Module } from "@nestjs/common";
import { ClassChanger } from "./class-changer.js";
import { SyllabusController } from "./syllabus.controller.js";
import { SyllabusEditor } from "./syllabus-editor.js";
import { SyllabusReader } from "./syllabus-reader.js";

@Module({
  controllers: [SyllabusController],
  providers: [ClassChanger, SyllabusEditor, SyllabusReader],
})
export class LearningModule {}
