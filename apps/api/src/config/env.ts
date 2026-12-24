import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
    /** Where the web app runs, exactly as browsers send it: no path and no slash at the end. */
    WEB_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((value) => URL.parse(value)?.origin === value, "must be an origin like https://example.com"),
    /**
     * How many proxies stand in front of the API. The visitor's IP address is read past that many.
     * Too high lets a visitor invent an address, too low makes everyone share the proxy's.
     */
    TRUSTED_PROXIES: z.coerce.number().int().min(0).default(0),
    /** High on purpose: many students share one address on mobile networks and at coaching centers. */
    LOGIN_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(60),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    /** Tests and local development can point this at a fake Google. */
    GOOGLE_ISSUER: z.url({ protocol: /^https?$/ }).default("https://accounts.google.com"),
    /** Brings the names and lengths of videos. Without it staff type them, and the rest works. */
    YOUTUBE_API_KEY: z.string().default(""),
    /** Tests can point this at a fake YouTube. */
    YOUTUBE_API_URL: z
      .url({ protocol: /^https?$/ })
      .default("https://www.googleapis.com/youtube/v3"),
  })
  .refine(
    (env) => env.NODE_ENV !== "production" || env.GOOGLE_ISSUER.startsWith("https:"),
    { path: ["GOOGLE_ISSUER"], message: "must use https in production" },
  )
  .refine(
    (env) => env.NODE_ENV !== "production" || env.YOUTUBE_API_URL.startsWith("https:"),
    { path: ["YOUTUBE_API_URL"], message: "must use https in production" },
  );

export type Env = z.infer<typeof envSchema>;

/**
 * Checks every setting once, at startup, so a missing or wrong value stops the process
 * instead of failing later in the middle of a request.
 * The error lists setting names and reasons only, never the values, because they hold passwords.
 */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment settings:\n${problems.join("\n")}`);
}
