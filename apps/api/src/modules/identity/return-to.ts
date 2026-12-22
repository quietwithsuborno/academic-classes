const MAX_LENGTH = 2_000;

/**
 * The page to go back to after a login. The value comes from a link anyone can make, so whatever
 * could lead away from our own web app becomes the home page.
 */
export function safeReturnTo(value: unknown, webOrigin: string): URL {
  const home = new URL("/", webOrigin);
  if (typeof value !== "string" || !value.startsWith("/") || value.length > MAX_LENGTH) return home;

  // Read it exactly as a browser would, then check where it leads.
  const url = URL.parse(value, webOrigin);
  if (!url || url.origin !== webOrigin) return home;
  // Pages only. An API address could start the next login by itself.
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return home;
  // The result of an earlier login.
  if (url.searchParams.has("login")) url.searchParams.delete("login");
  return url;
}
