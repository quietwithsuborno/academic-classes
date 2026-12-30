import { createDatabase } from "@academic-classes/db";
import { pino } from "pino";
import { parseWorkerEnv } from "./config/env.js";
import { withoutQueryValues } from "./config/logging.js";
import { runWorker } from "./worker/run-worker.js";

// The second process of the API: opens courses that were paid, and tells people the news. It has no
// port. Start it before a new version of the API, so nobody writes an event that nobody knows.

function readEnvOrExit() {
  try {
    return parseWorkerEnv(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const env = readEnvOrExit();
const log = pino({
  level: env.LOG_LEVEL,
  base: { process: "worker" },
  serializers: { err: (error: Error) => withoutQueryValues(pino.stdSerializers.errWithCause(error)) },
});
const { db, close } = createDatabase({
  url: env.DATABASE_URL,
  onIdleError: (error) => log.error({ err: error }, "Lost an idle connection"),
});
const worker = runWorker(db, log);
log.info("Worker started");

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    void worker
      .stop()
      .then(close)
      .then(() => log.info("Worker stopped"));
  });
}
