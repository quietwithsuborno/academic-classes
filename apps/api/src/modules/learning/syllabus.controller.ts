import {
  type CopiedCourse,
  copiedCourseSchema,
  type CopyCourseRequest,
  copyCourseRequestSchema,
  type CourseParams,
  courseParamsSchema,
  type Version,
  versionRequestSchema,
  versionSchema,
} from "@academic-classes/contracts/catalog";
import {
  type ChapterParams,
  chapterParamsSchema,
  type ChapterRequest,
  chapterRequestSchema,
  type ClassChanged,
  classChangedSchema,
  type ClassChangePlan,
  classChangePlanSchema,
  type ClassChangeQuery,
  classChangeQuerySchema,
  type ClassChangeRequest,
  classChangeRequestSchema,
  type CourseSubjectParams,
  courseSubjectParamsSchema,
  type CourseVersions,
  courseVersionsSchema,
  type LayoutRequest,
  layoutRequestSchema,
  type LectureFreeRequest,
  lectureFreeRequestSchema,
  type LectureParams,
  lectureParamsSchema,
  type LectureRequest,
  lectureRequestSchema,
  type NewChaptersRequest,
  newChaptersRequestSchema,
  type NewLecturesRequest,
  newLecturesRequestSchema,
  type NewSubjectRequest,
  newSubjectRequestSchema,
  type OrderRequest,
  orderRequestSchema,
  type Outline,
  type OutlineDraftRequest,
  outlineDraftRequestSchema,
  type OutlineSaved,
  outlineSavedSchema,
  outlineSchema,
  type ScheduleRequest,
  scheduleRequestSchema,
} from "@academic-classes/contracts/learning";
import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { ClassChanger } from "./class-changer.js";
import { CourseCopier } from "./course-copier.js";
import { CoursePublisher } from "./course-publisher.js";
import { SyllabusEditor } from "./syllabus-editor.js";
import { SyllabusReader } from "./syllabus-reader.js";

const course = { schema: courseParamsSchema };
const courseSubject = { schema: courseSubjectParamsSchema };
const chapter = { schema: chapterParamsSchema };
const lecture = { schema: lectureParamsSchema };
const versionOnly = { schema: versionRequestSchema };

/**
 * With "catalog.editOwnCourse" alone, only the assigned courses exist. The services check that.
 * After a change of the order or the dates, the page reads the outline again.
 */
@Controller("staff/courses/:id")
export class SyllabusController {
  constructor(
    private readonly reader: SyllabusReader,
    private readonly editor: SyllabusEditor,
    private readonly classChanger: ClassChanger,
    private readonly publisher: CoursePublisher,
    private readonly copier: CourseCopier,
  ) {}

  @RequirePermission("catalog.manageCourses")
  @Answers(copiedCourseSchema)
  @Post("copy")
  @HttpCode(200)
  copy(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: copyCourseRequestSchema }) request: CopyCourseRequest,
  ): Promise<CopiedCourse> {
    return this.copier.copy(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(outlineSchema)
  @Get("outline")
  read(@CurrentUser() user: SignedInUser, @Param(course) { id }: CourseParams): Promise<Outline> {
    return this.reader.read(user, id);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(outlineSavedSchema)
  @Put("outline")
  saveOutline(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: outlineDraftRequestSchema }) request: OutlineDraftRequest,
  ): Promise<OutlineSaved> {
    return this.publisher.saveOutline(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Post("apply")
  @HttpCode(204)
  async apply(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: courseVersionsSchema }) versions: CourseVersions,
  ) {
    await this.publisher.apply(user, id, versions);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Post("reset")
  @HttpCode(204)
  async reset(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: courseVersionsSchema }) versions: CourseVersions,
  ) {
    await this.publisher.reset(user, id, versions);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Put("outline/layout")
  setLayout(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: layoutRequestSchema }) request: LayoutRequest,
  ): Promise<Version> {
    return this.editor.setLayout(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Put("outline/schedule")
  setSchedule(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: scheduleRequestSchema }) request: ScheduleRequest,
  ): Promise<Version> {
    return this.editor.setSchedule(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Put("outline/order")
  setOrder(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: orderRequestSchema }) request: OrderRequest,
  ): Promise<Version> {
    return this.editor.setOrder(user, id, request);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Post("subjects")
  @HttpCode(200)
  addSubject(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: newSubjectRequestSchema }) request: NewSubjectRequest,
  ): Promise<Version> {
    return this.editor.addSubject(user, id, request);
  }

  @RequirePermission("catalog.deleteCourses")
  @Answers(versionSchema)
  @Post("subjects/:courseSubjectId/remove")
  @HttpCode(200)
  removeSubject(
    @CurrentUser() user: SignedInUser,
    @Param(courseSubject) { id, courseSubjectId }: CourseSubjectParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.remove(user, id, "subject", courseSubjectId, version);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Post("chapters")
  @HttpCode(200)
  addChapters(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: newChaptersRequestSchema }) request: NewChaptersRequest,
  ): Promise<Version> {
    return this.editor.addChapters(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Put("chapters/:chapterId")
  saveChapter(
    @CurrentUser() user: SignedInUser,
    @Param(chapter) { id, chapterId }: ChapterParams,
    @Body({ schema: chapterRequestSchema }) request: ChapterRequest,
  ): Promise<Version> {
    return this.editor.saveChapter(user, id, chapterId, request);
  }

  @RequirePermission("catalog.deleteCourses")
  @Answers(versionSchema)
  @Post("chapters/:chapterId/remove")
  @HttpCode(200)
  removeChapter(
    @CurrentUser() user: SignedInUser,
    @Param(chapter) { id, chapterId }: ChapterParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.remove(user, id, "chapter", chapterId, version);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Post("lectures")
  @HttpCode(200)
  addLectures(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: newLecturesRequestSchema }) request: NewLecturesRequest,
  ): Promise<Version> {
    return this.editor.addLectures(user, id, request);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(versionSchema)
  @Put("lectures/:lectureId")
  saveLecture(
    @CurrentUser() user: SignedInUser,
    @Param(lecture) { id, lectureId }: LectureParams,
    @Body({ schema: lectureRequestSchema }) request: LectureRequest,
  ): Promise<Version> {
    return this.editor.saveLecture(user, id, lectureId, request);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(versionSchema)
  @Put("lectures/:lectureId/free")
  setFree(
    @CurrentUser() user: SignedInUser,
    @Param(lecture) { id, lectureId }: LectureParams,
    @Body({ schema: lectureFreeRequestSchema }) request: LectureFreeRequest,
  ): Promise<Version> {
    return this.editor.setFree(user, id, lectureId, request);
  }

  @RequirePermission("catalog.deleteCourses")
  @Answers(versionSchema)
  @Post("lectures/:lectureId/remove")
  @HttpCode(200)
  removeLecture(
    @CurrentUser() user: SignedInUser,
    @Param(lecture) { id, lectureId }: LectureParams,
    @Body(versionOnly) { version }: Version,
  ): Promise<Version> {
    return this.editor.remove(user, id, "lecture", lectureId, version);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(classChangePlanSchema)
  @Get("class-change")
  planClassChange(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Query({ schema: classChangeQuerySchema }) { gradeId }: ClassChangeQuery,
  ): Promise<ClassChangePlan> {
    return this.classChanger.plan(user, id, gradeId);
  }

  @RequirePermission("catalog.manageCourses")
  @Answers(classChangedSchema)
  @Post("class-change")
  @HttpCode(200)
  changeClass(
    @CurrentUser() user: SignedInUser,
    @Param(course) { id }: CourseParams,
    @Body({ schema: classChangeRequestSchema }) request: ClassChangeRequest,
  ): Promise<ClassChanged> {
    return this.classChanger.change(user, id, request);
  }
}
