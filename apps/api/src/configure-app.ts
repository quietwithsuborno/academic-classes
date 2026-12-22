import { StandardSchemaValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";

/** Settings for the whole app. Tests call this too, so they run the same app as production. */
export function configureApp(app: NestExpressApplication) {
  app.disable("x-powered-by");
  // Checks request data against the Zod schema given in @Body({ schema }), @Query and @Param.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // On a stop signal, finish running requests and close the database and Valkey connections.
  // Ending with process.exit lets the logger write its last lines first.
  app.enableShutdownHooks([], { useProcessExit: true });
}
