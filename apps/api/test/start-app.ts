import "reflect-metadata";
import type { LoggerService, Type } from "@nestjs/common";
import { AppModule } from "../src/app.module.js";
import { parseEnv } from "../src/config/env.js";
import { createApp } from "../src/create-app.js";

export const WEB_ORIGIN = "https://web.test";

/** Enough to start with. Nothing listens there. */
export const unusedServices = {
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  STORAGE_ENDPOINT: "http://127.0.0.1:1",
  STORAGE_BUCKET: "images",
  STORAGE_ACCESS_KEY: "key",
  STORAGE_SECRET_KEY: "secret-storage",
  STORAGE_PUBLIC_URL: "http://127.0.0.1:1/images",
};

type Options = { controllers?: Type[]; logger?: LoggerService };

/** Starts the real app on a free port, with extra routes for the test. */
export async function startApp(settings: Record<string, string>, options: Options = {}) {
  const env = parseEnv({ NODE_ENV: "test", LOG_LEVEL: "fatal", WEB_ORIGIN, ...unusedServices, ...settings });
  const app = await createApp({ ...AppModule.forRoot(env), controllers: options.controllers }, env, {
    logger: options.logger ?? false,
    // Fail the test instead of ending the process.
    abortOnError: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
  } catch (error) {
    await app.close();
    throw error;
  }
  return { app, url: await app.getUrl() };
}
