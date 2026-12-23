import type { QuestionBank } from "@academic-classes/contracts/question-bank";
import type { Database } from "@academic-classes/db";
import { type DynamicModule, Global, Module } from "@nestjs/common";
import { DATABASE } from "../infrastructure/database.module.js";
import { QUESTION_BANK } from "../infrastructure/question-bank.js";
import { QbClassesController } from "./qb-classes.controller.js";

/** The HTTP side of the Question Bank. The package itself knows nothing of HTTP or of this app. */
@Global()
@Module({ controllers: [QbClassesController] })
export class QuestionBankModule {
  static forRoot(create: (db: Database) => QuestionBank): DynamicModule {
    return {
      module: QuestionBankModule,
      providers: [{ provide: QUESTION_BANK, inject: [DATABASE], useFactory: create }],
      exports: [QUESTION_BANK],
    };
  }
}
