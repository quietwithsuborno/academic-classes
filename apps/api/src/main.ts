import "reflect-metadata";
import type { Database } from "@academic-classes/db";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { type Env, parseEnv } from "./config/env.js";
import { createApp } from "./create-app.js";
import { DATABASE } from "./infrastructure/database.module.js";
import { runWorker } from "./worker/run-worker.js";

function readEnvOrExit(): Env {
  try {
    return parseEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = readEnvOrExit();
const app = await createApp(AppModule.forRoot(env), env, { bufferLogs: true });
app.useLogger(app.get(Logger));
await app.listen(env.API_PORT);

// On a server the Worker is a process of its own: see worker.ts. A second one next to "pnpm dev"
// would only cost memory.
if (env.NODE_ENV === "development") {
  runWorker(app.get<Database>(DATABASE), {
    warn: (fields, message) => console.warn(message, fields),
    error: (fields, message) => console.error(message, fields),
  });
}
