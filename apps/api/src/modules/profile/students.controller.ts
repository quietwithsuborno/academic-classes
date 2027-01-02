import {
  type StudentDetails,
  studentDetailsSchema,
  type StudentHistory,
  type StudentHistoryQuery,
  studentHistoryQuerySchema,
  studentHistorySchema,
  type StudentList,
  studentListSchema,
  type StudentSearch,
  studentSearchSchema,
} from "@academic-classes/contracts/profile";
import { type UserParams, userParamsSchema } from "@academic-classes/contracts/staff";
import { Controller, Get, Param, Query } from "@nestjs/common";
import { RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { StudentDirectory } from "./student-directory.js";

const student = { schema: userParamsSchema };

/** Changes to an account are under "users", because Identity makes them. */
@RequirePermission("identity.manageUsers")
@Controller("students")
export class StudentsController {
  constructor(private readonly directory: StudentDirectory) {}

  @Answers(studentListSchema)
  @Get()
  list(@Query({ schema: studentSearchSchema }) query: StudentSearch): Promise<StudentList> {
    return this.directory.list(query);
  }

  @Answers(studentDetailsSchema)
  @Get(":id")
  details(@Param(student) { id }: UserParams): Promise<StudentDetails> {
    return this.directory.details(id);
  }

  @Answers(studentHistorySchema)
  @Get(":id/history")
  history(
    @Param(student) { id }: UserParams,
    @Query({ schema: studentHistoryQuerySchema }) { before }: StudentHistoryQuery,
  ): Promise<StudentHistory> {
    return this.directory.history(id, before);
  }
}
