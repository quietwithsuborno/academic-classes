import "reflect-metadata";
import { writeFile } from "node:fs/promises";
import { AppModule } from "../app.module.js";
import { parseEnv } from "../config/env.js";
import { createApp } from "../create-app.js";
import { buildOpenApi } from "../http/openapi.js";

// Writes openapi.json, from which the typed client of the web app is made: pnpm api-client

// Nothing connects to these. In preview mode Nest reads the routes and starts no service.
const env = parseEnv({
  DATABASE_URL: "postgres://unused@localhost/unused",
  VALKEY_URL: "redis://localhost",
  WEB_ORIGIN: "http://localhost:3000",
  GOOGLE_CLIENT_ID: "unused",
  GOOGLE_CLIENT_SECRET: "unused",
  STORAGE_ENDPOINT: "http://localhost",
  STORAGE_BUCKET: "unused",
  STORAGE_ACCESS_KEY: "unused",
  STORAGE_SECRET_KEY: "unused",
  STORAGE_PUBLIC_URL: "http://localhost",
});
const app = await createApp(AppModule.forRoot(env), env, {
  preview: true,
  abortOnError: false,
  logger: ["error"],
});
const file = new URL("../../openapi.json", import.meta.url);
await writeFile(file, `${JSON.stringify(buildOpenApi(app), null, 2)}\n`);
await app.close();
