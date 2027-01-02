import { academicClassesWorkspaceId } from "@academic-classes/contracts/question-bank";
import { createQuestionBank } from "@academic-classes/question-bank";
import { type DynamicModule, Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { ConfigModule } from "./config/config.module.js";
import type { Env } from "./config/env.js";
import { loggingOptions } from "./config/logging.js";
import { HealthModule } from "./health/health.module.js";
import { HttpModule } from "./http/http.module.js";
import { AuditNamesModule } from "./infrastructure/audit-names.js";
import { DatabaseModule } from "./infrastructure/database.module.js";
import { ValkeyModule } from "./infrastructure/valkey.module.js";
import { CatalogModule } from "./modules/catalog/index.js";
import { CommerceModule } from "./modules/commerce/index.js";
import { EnrollmentModule } from "./modules/enrollment/index.js";
import { FilesModule } from "./modules/files/index.js";
import { IdentityModule } from "./modules/identity/index.js";
import { LearningModule } from "./modules/learning/index.js";
import { NotificationModule } from "./modules/notification/index.js";
import { ProfileModule } from "./modules/profile/index.js";
import { SiteContentModule } from "./modules/site-content/index.js";
import { QuestionBankModule } from "./question-bank/question-bank.module.js";

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(env),
        LoggerModule.forRoot(loggingOptions(env)),
        DatabaseModule,
        ValkeyModule,
        AuditNamesModule,
        HttpModule,
        HealthModule,
        IdentityModule,
        FilesModule,
        QuestionBankModule.forRoot((db) => createQuestionBank(db, academicClassesWorkspaceId)),
        CatalogModule,
        LearningModule,
        SiteContentModule,
        EnrollmentModule,
        CommerceModule,
        NotificationModule,
        ProfileModule,
      ],
    };
  }
}
