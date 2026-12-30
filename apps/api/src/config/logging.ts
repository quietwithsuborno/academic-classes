import { DrizzleQueryError } from "drizzle-orm";
import type { Params } from "nestjs-pino";
import type { Env } from "./env.js";

/**
 * A failed query carries the values it was sent with, such as email addresses. Keeps only what
 * helps to find the mistake. Pino has already turned the error into a plain object here.
 */
export function withoutQueryValues(error: { raw?: unknown; stack?: string }) {
  const failed = error.raw;
  if (!(failed instanceof DrizzleQueryError)) return error;
  const cause = (failed.cause ?? {}) as { message?: string; code?: string; constraint?: string };
  return {
    type: "DrizzleQueryError",
    message: cause.message,
    code: cause.code,
    constraint: cause.constraint,
    query: failed.query,
    // Only the places in the code. The lines before them repeat the values.
    stack: failed.stack?.split("\n").filter((line) => /^\s+at /.test(line)).join("\n"),
  };
}

/** JSON logs in production, readable lines in development. */
export function loggingOptions(env: Env): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      // Set in create-app.ts, so that errors before this point have it too.
      genReqId: (req) => req.id,
      // Addresses carry login codes and search words, so only the part before "?" is logged.
      serializers: {
        err: withoutQueryValues,
        req: (req: { url: string }) => ({
          ...req,
          url: req.url.split("?")[0],
          query: undefined,
        }),
      },
      // Login tokens must never reach the logs.
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "req.headers.referer",
        'res.headers["set-cookie"]',
        "res.headers.location",
      ],
      autoLogging: { ignore: (req) => req.url?.startsWith("/health/") ?? false },
      transport:
        env.NODE_ENV === "development"
          ? { target: "pino-pretty", options: { singleLine: true, translateTime: "SYS:HH:MM:ss" } }
          : undefined,
    },
  };
}
