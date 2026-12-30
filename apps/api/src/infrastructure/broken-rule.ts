/** The name of the database rule that refused a query, for example "grades_slug_key". */
export function brokenRule(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  return (error.cause as { constraint?: string } | undefined)?.constraint;
}

/** The SQLSTATE code of a query that failed, for example "40P01" for a deadlock. */
export function sqlState(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  return (error.cause as { code?: string } | undefined)?.code;
}
