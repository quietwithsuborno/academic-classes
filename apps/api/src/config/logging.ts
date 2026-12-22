import type { Params } from "nestjs-pino";
import type { Env } from "./env.js";

/** JSON logs in production, readable lines in development. */
export function loggingOptions(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      // Set in create-app.ts, so that errors before this point have it too.
      genReqId: (req) => req.id,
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
