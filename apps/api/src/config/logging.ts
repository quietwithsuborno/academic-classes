import { randomUUID } from "node:crypto";
import type { Params } from "nestjs-pino";
import type { Env } from "./env.js";

/** JSON logs in production, readable lines in development. */
export function loggingOptions(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      // One id per request, so all of its log lines can be found together.
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      // Login tokens must never reach the logs.
      redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
      autoLogging: { ignore: (req) => req.url?.startsWith("/health/") ?? false },
      transport:
        env.NODE_ENV === "development"
          ? { target: "pino-pretty", options: { singleLine: true, translateTime: "SYS:HH:MM:ss" } }
          : undefined,
    },
  };
}
