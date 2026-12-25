import { cache } from "react";
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import type { paths } from "./schema";

// Public site-এর তথ্য API থেকে, ৬০ সেকেন্ডের cache সহ (ধাপ ২-৪)। Cache সবার জন্য এক, তাই এখানে কখনো cookie বা কে
// login করা তা আসে না। Page-এর জন্য তথ্য সাজানো: `lib/public-site.ts`।

type PublicPath =
  | "/api/v1/grades"
  | "/api/v1/courses"
  | "/api/v1/courses/{slug}"
  | "/api/v1/courses/{slug}/syllabus"
  | "/api/v1/course-totals"
  | "/api/v1/mentors"
  | "/api/v1/mentors/{slug}"
  | "/api/v1/site"
  | "/api/v1/policies/{key}";
type Answer<Path extends PublicPath> = paths[Path]["get"]["responses"][200]["content"]["application/json"];

/** `missing`: API বলেছে নেই (404)। `failed`: API থেকে উত্তর আসেনি, তাই আছে কি না জানা নেই। */
export type Loaded<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "failed" };

/** ঠিকানার নাম এর বাইরে হলে API-কে জিজ্ঞেস করারই দরকার নেই, cache-ও ভরে না */
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_NAME = 100;

/** উত্তর না এলে throw করে, যাতে ব্যর্থ উত্তর cache-এ না বসে: পরের request আবার চেষ্টা করে */
async function load(path: string): Promise<{ data: unknown } | null> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 120 });
  const response = await fetch(`${process.env.API_ORIGIN}${path}`, { signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return { data: await response.json() };
}

/** API বন্ধ থাকলেও page চলুক। এক request-এ একই ঠিকানা একবারই ডাকা হয়। */
const loadOnce = cache(async (path: string): Promise<Loaded<unknown>> => {
  await connection(); // build-এর সময় API না-ও থাকতে পারে; তাই জিজ্ঞেস করা শুধু request এলে
  try {
    const found = await load(path);
    return found ? { state: "ok", data: found.data } : { state: "missing" };
  } catch (error) {
    console.error("The public site could not be loaded from the API", error);
    return { state: "failed" };
  }
});

export async function loadPublic<Path extends PublicPath>(
  path: Path,
  ...[name]: Path extends `${string}{${string}` ? [name: string] : []
): Promise<Loaded<Answer<Path>>> {
  if (name !== undefined && (name.length > MAX_NAME || !NAME.test(name))) return { state: "missing" };
  // উত্তরের ধরন API-র নিজের schema থেকে (`pnpm api-client`)
  return loadOnce(name === undefined ? path : path.replace(/\{\w+\}/, name)) as Promise<Loaded<Answer<Path>>>;
}
