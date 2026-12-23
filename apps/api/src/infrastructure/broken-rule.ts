/** The name of the database rule that refused a query, for example "grades_slug_key". */
export function brokenRule(error: unknown): string | undefined {
  if (!(error instanceof Error)) return undefined;
  return (error.cause as { constraint?: string } | undefined)?.constraint;
}
