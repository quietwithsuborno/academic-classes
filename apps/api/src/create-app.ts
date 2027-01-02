import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import {
  type DynamicModule,
  type NestApplicationOptions,
  StandardSchemaSerializerInterceptor,
  StandardSchemaValidationPipe,
} from "@nestjs/common";
import { NestFactory, Reflector } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { NextFunction, Request, Response } from "express";
import type { Env } from "./config/env.js";
import { ApiError } from "./http/api-error.js";

function prepareRequest(request: Request & { id?: string }, response: Response, next: NextFunction) {
  // One id per request, so all of its log lines can be found together.
  request.id = randomUUID();
  response.setHeader("X-Request-Id", request.id);
  // Answers belong to one person. No browser or CDN may keep them for the next one.
  response.setHeader("Cache-Control", "no-store");
  next();
}

const isSyllabus = ({ url = "", headers }: IncomingMessage) =>
  /^\/api\/v1\/staff\/courses\/[^/]+\/outline$/.test(url) &&
  headers["content-type"]?.startsWith("application/json") === true;

const fieldPath = (path: readonly (PropertyKey | { key: PropertyKey })[] = []) =>
  path.map((part) => String(typeof part === "object" ? part.key : part)).join(".");

/** Builds the app with its settings. Tests use this too, so they run the same app as production. */
export async function createApp(module: DynamicModule, env: Env, options?: NestApplicationOptions) {
  const app = await NestFactory.create<NestExpressApplication>(module, {
    ...options,
    bodyParser: false,
  });
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUSTED_PROXIES);
  app.use(prepareRequest);
  // JSON only. A form on another site can send the other types without asking the browser first.
  // A whole syllabus is much larger than anything else. Every other address keeps the usual limit.
  app.useBodyParser("json", { limit: "2mb", type: isSyllabus });
  app.useBodyParser("json");
  // Health checks come from the hosting platform, not from the web app, so they have no version.
  app.setGlobalPrefix("api/v1", { exclude: ["health/live", "health/ready", "health/work"] });

  // Checks request data against the Zod schema given in @Body({ schema }), @Query and @Param.
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new ApiError("VALIDATION", {
          fields: issues.map((issue) => ({ path: fieldPath(issue.path), code: "INVALID" })),
        }),
    }),
  );
  // Checks answers against the schema given in @Answers().
  app.useGlobalInterceptors(new StandardSchemaSerializerInterceptor(app.get(Reflector)));
  // On a stop signal, finish running requests and close the database and Valkey connections.
  // Ending with process.exit lets the logger write its last lines first.
  app.enableShutdownHooks([], { useProcessExit: true });
  return app;
}
