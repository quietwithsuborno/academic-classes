import { parseStorageEnv } from "../config/env.js";
import { setupStorage } from "../infrastructure/storage-client.js";

// Creates the bucket for images with its rules. It can run again at any time: pnpm storage:setup

try {
  const { WEB_ORIGIN, ...settings } = parseStorageEnv(process.env);
  await setupStorage(settings, WEB_ORIGIN);
  console.log("The storage is ready.");
} catch (error) {
  console.error(error instanceof Error ? error.message || error.name : error);
  process.exitCode = 1;
}
