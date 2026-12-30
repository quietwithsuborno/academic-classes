import type { Database } from "@academic-classes/db";
import { BATCH, deliverDue } from "../infrastructure/outbox.js";
import { outboxes } from "./outboxes.js";

const PAUSE_MS = 2_000;

type Log = {
  warn: (fields: object, message: string) => void;
  error: (fields: object, message: string) => void;
};

/** Delivers events until it is stopped. More than one can run at the same time. */
export function runWorker(db: Database, log: Log) {
  let stopped = false;
  let wakeUp = () => {};
  const pause = () =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, PAUSE_MS);
      wakeUp = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  const round = async (): Promise<boolean> => {
    let more = false;
    for (const outbox of outboxes) {
      try {
        const delivered = await deliverDue(db, outbox, {
          stuck: ({ error, ...event }) =>
            log.error({ err: error, ...event }, "An event is stuck. See the command stuck-events"),
          retried: ({ error, ...event }) =>
            log.warn({ err: error, ...event }, "An event failed and will be tried again"),
        });
        more ||= delivered === BATCH;
      } catch (error) {
        // For example the database is away for a moment. Nothing is lost: the events are in it.
        log.error({ err: error, module: outbox.module }, "Could not read the outbox");
      }
    }
    return more;
  };

  const finished = (async () => {
    while (!stopped) {
      const more = await round();
      if (!more && !stopped) await pause();
    }
  })();
  return {
    /** Finishes what it is doing. */
    stop: async () => {
      stopped = true;
      wakeUp();
      await finished;
    },
  };
}
