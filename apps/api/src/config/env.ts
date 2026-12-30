import { z } from "zod";

const settingsSchema = z.object({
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
  /** Any storage that speaks S3. Images are kept there, and browsers upload to it directly. */
  STORAGE_ENDPOINT: z.url({ protocol: /^https?$/ }),
  STORAGE_REGION: z.string().min(1).default("us-east-1"),
  STORAGE_BUCKET: z.string().min(3),
  STORAGE_ACCESS_KEY: z.string().min(1),
  STORAGE_SECRET_KEY: z.string().min(1),
  /** Where browsers read the images: the bucket itself or a CDN in front of it. */
  STORAGE_PUBLIC_URL: z
    .url({ protocol: /^https?$/ })
    .refine((value) => !value.endsWith("/"), "must not end with a slash"),
  /** Brings the names and lengths of videos. Without it staff type them, and the rest works. */
  YOUTUBE_API_KEY: z.string().default(""),
  /** Tests can point this at a fake YouTube. */
  YOUTUBE_API_URL: z
    .url({ protocol: /^https?$/ })
    .default("https://www.googleapis.com/youtube/v3"),
});

const envSchema = settingsSchema.superRefine((env, context) => {
  if (env.NODE_ENV !== "production") return;
  for (const name of [
    "GOOGLE_ISSUER",
    "YOUTUBE_API_URL",
    "STORAGE_ENDPOINT",
    "STORAGE_PUBLIC_URL",
  ] as const) {
    if (!env[name].startsWith("https:")) {
      context.addIssue({ code: "custom", path: [name], message: "must use https in production" });
    }
  }
});

const storageSchema = settingsSchema.pick({
  STORAGE_ENDPOINT: true,
  STORAGE_REGION: true,
  STORAGE_BUCKET: true,
  STORAGE_ACCESS_KEY: true,
  STORAGE_SECRET_KEY: true,
});

export type Env = z.infer<typeof envSchema>;
export type StorageSettings = z.infer<typeof storageSchema>;

/**
 * Checks every setting once, at startup, so a missing or wrong value stops the process
 * instead of failing later in the middle of a request.
 * The error lists setting names and reasons only, never the values, because they hold passwords.
 */
export const parseEnv = (source: NodeJS.ProcessEnv): Env => parse(envSchema, source);

/** Only what the commands need that work with the storage. */
export const parseStorageEnv = (source: NodeJS.ProcessEnv) =>
  parse(storageSchema.extend({ WEB_ORIGIN: settingsSchema.shape.WEB_ORIGIN }), source);

/** Only what the Worker needs. */
export const parseWorkerEnv = (source: NodeJS.ProcessEnv) =>
  parse(settingsSchema.pick({ LOG_LEVEL: true, DATABASE_URL: true }), source);

function parse<T>(schema: z.ZodType<T>, source: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment settings:\n${problems.join("\n")}`);
}
