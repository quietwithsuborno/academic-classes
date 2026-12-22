import "reflect-metadata";
import { StandardSchemaValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { type Env, parseEnv } from "./config/env.js";

function readEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = readEnvOrExit();
const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(env), {
  bufferLogs: true,
});
app.useLogger(app.get(Logger));
app.disable("x-powered-by");
// Checks request data against the Zod schema given in @Body({ schema }), @Query and @Param.
app.useGlobalPipes(new StandardSchemaValidationPipe());
// On a stop signal, finish running requests and close the database and Valkey connections.
app.enableShutdownHooks();
await app.listen(env.API_PORT);
