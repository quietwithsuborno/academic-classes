import {
  type FileParams,
  fileParamsSchema,
  fileSchema,
  type NewFile,
  type NewFileRequest,
  newFileRequestSchema,
  newFileSchema,
  type StoredFile,
} from "@academic-classes/contracts/files";
import { Body, Controller, HttpCode, Param, Post } from "@nestjs/common";
import { CurrentUser, RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import type { SignedInUser } from "../../http/authenticator.js";
import { RateLimitPerPerson } from "../../http/rate-limit.guard.js";
import { FileStore } from "./file-store.js";

/** The exact permission depends on what the image is for. */
@RequirePermission("catalog.manageCourses", "site.edit")
@Controller("staff/files")
export class FilesController {
  constructor(private readonly store: FileStore) {}

  @RateLimitPerPerson(30)
  @Answers(newFileSchema)
  @Post()
  @HttpCode(200)
  start(
    @CurrentUser() user: SignedInUser,
    @Body({ schema: newFileRequestSchema }) request: NewFileRequest,
  ): Promise<NewFile> {
    return this.store.start(user.id, request);
  }

  @Answers(fileSchema)
  @Post(":id/finish")
  @HttpCode(200)
  finish(
    @CurrentUser() user: SignedInUser,
    @Param({ schema: fileParamsSchema }) { id }: FileParams,
  ): Promise<StoredFile> {
    return this.store.finish(user.id, id);
  }

  @RateLimitPerPerson(30)
  @Answers(fileSchema)
  @Post(":id/copy")
  @HttpCode(200)
  copy(
    @CurrentUser() user: SignedInUser,
    @Param({ schema: fileParamsSchema }) { id }: FileParams,
  ): Promise<StoredFile> {
    return this.store.copy(user.id, id);
  }
}
