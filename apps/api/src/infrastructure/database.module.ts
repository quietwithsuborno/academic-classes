import { createDatabase, type Database } from "@academic-classes/db";
import { Global, Inject, Logger, Module, type OnApplicationShutdown } from "@nestjs/common";
import { ENV } from "../config/config.module.js";
import type { Env } from "../config/env.js";

export const DATABASE = Symbol("DATABASE");
const DATABASE_CONNECTION = Symbol("DATABASE_CONNECTION");

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CONNECTION,
      inject: [ENV],
      useFactory: (env: Env) => {
        const logger = new Logger("Database");
        return createDatabase({
          url: env.DATABASE_URL,
          onIdleError: (error) => logger.error(`Lost an idle connection: ${error.message}`),
        });
      },
    },
    {
      provide: DATABASE,
      inject: [DATABASE_CONNECTION],
      useFactory: (connection: ReturnType<typeof createDatabase>): Database => connection.db,
    },
  ],
  exports: [DATABASE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(
    @Inject(DATABASE_CONNECTION) private readonly connection: ReturnType<typeof createDatabase>,
  ) {}

  async onApplicationShutdown() {
    await this.connection.close();
    new Logger("Database").log("Connections closed");
  }
}
