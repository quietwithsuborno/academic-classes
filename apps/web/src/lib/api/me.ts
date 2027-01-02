import { cache } from "react";
import type { Loaded } from "./public";
import type { paths } from "./schema";
import { serverApi } from "./session";

// যে login করা তার নিজের তথ্য: কার্ট, অর্ডার, কোর্স, notification। শুধু `usesApi()` সত্য হলে ডাকা; demo-র mock মেলানো হয়
// `lib/auth.ts`, `lib/buying.ts`, `lib/study.ts` আর `lib/notifications.ts`-এ। এক request-এ একই জিনিস একবারই আনা হয়।

type Answer<Path extends keyof paths> = paths[Path] extends {
  get: { responses: { 200: { content: { "application/json": infer Body } } } };
}
  ? Body
  : never;

export type ApiCart = Answer<"/api/v1/me/cart">;
export type ApiOrder = Answer<"/api/v1/me/orders/{id}">;
export type MyCourse = Answer<"/api/v1/me/courses">["courses"][number];
export type MyCourseDetails = Answer<"/api/v1/me/courses/{slug}">;

const timeLimit = () => AbortSignal.timeout(5000);

/** `missing`: নেই, বা এই মানুষের না; কোনটা, তা API বলে না। `failed`: উত্তর আসেনি। */
async function load<T>(
  what: string,
  run: (api: Awaited<ReturnType<typeof serverApi>>) => Promise<{ data?: T; response: Response }>,
): Promise<Loaded<T>> {
  try {
    const { data, response } = await run(await serverApi());
    if (data) return { state: "ok", data };
    // 400: ঠিকানায় লেখা id বা নাম কোনো id বা নামই না
    if ([400, 403, 404].includes(response.status)) return { state: "missing" };
    console.error(`Could not load ${what}`, response.status);
  } catch (error) {
    console.error(`Could not load ${what}`, error);
  }
  return { state: "failed" };
}

export const loadMyCourses = cache(() =>
  load("the courses of a student", (api) => api.GET("/api/v1/me/courses", { signal: timeLimit() })),
);

export const loadMyCourse = cache((slug: string) =>
  load("a course of a student", (api) =>
    api.GET("/api/v1/me/courses/{slug}", { params: { path: { slug } }, signal: timeLimit() }),
  ),
);

/** ভিডিওর অংশগুলো, ক্রমে। `missing`: তালাবন্ধ, এখনো খোলেনি, বা ভিডিও নেই। */
export const loadLectureVideo = cache((id: string) =>
  load("the video of a lecture", (api) =>
    api.GET("/api/v1/lectures/{id}/video", { params: { path: { id } }, signal: timeLimit() }),
  ),
);

export const loadMyProfile = cache(() => load("the profile of a student", (api) => api.GET("/api/v1/me/profile", { signal: timeLimit() })));

export const loadCart = cache(() => load("the cart", (api) => api.GET("/api/v1/me/cart", { signal: timeLimit() })));

export const loadOrders = cache((after?: string) =>
  load("the orders", (api) => api.GET("/api/v1/me/orders", { params: { query: { after } }, signal: timeLimit() })),
);

export const loadOrder = cache((id: string) =>
  load("an order", (api) => api.GET("/api/v1/me/orders/{id}", { params: { path: { id } }, signal: timeLimit() })),
);

export const loadNotifications = cache(() =>
  load("the notifications", (api) => api.GET("/api/v1/me/notifications", { signal: timeLimit() })),
);
