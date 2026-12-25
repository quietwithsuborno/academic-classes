import type { z } from "zod";
import { ApiError } from "./api-error.js";

/** Refuses text that is still unfinished, and says where. */
export function complete<T>(schema: z.ZodType<T>, value: unknown, part?: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw ApiError.missing(
    result.error.issues.map(({ path }) => [...(part ? [part] : []), ...path].join(".")),
  );
}
