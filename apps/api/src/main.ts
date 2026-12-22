import "reflect-metadata";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module.js";
import { type Env, parseEnv } from "./config/env.js";
import { createApp } from "./create-app.js";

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
