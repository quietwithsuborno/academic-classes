import { getTranslations } from "next-intl/server";
import { routes } from "@/config/site";
import { loadMyCourses, loadNotifications } from "./api/me";
import { usesApi } from "./api/session";
import { getMockNotifications } from "./mock-data/notifications";
import { getMockPageSettings } from "./mock-data/pages";
import { getCourses } from "./public-site";
import type { AppNotification, LocalizedText } from "./types";

/**
 * Student-এর খবর, নতুন আগে (D-13); আনা না গেলে null। API থেকে এখন আসে তিন রকম: কোর্স চালু হয়েছে, কোর্স বন্ধ হয়েছে, আর পেমেন্টে সমস্যা।
 * ক্লাস, পরীক্ষা আর নোটিশের খবর ধাপ ৪-৬-এ।
 */
export async function getNotifications(): Promise<AppNotification[] | null> {
  if (!usesApi()) return (await getMockPageSettings()).notificationsError ? null : getMockNotifications();
  const [list, mine] = await Promise.all([loadNotifications(), loadMyCourses()]);
  if (list.state !== "ok") return null;
  const [bn, en] = await Promise.all([
    getTranslations({ locale: "bn", namespace: "Notifications.payment" }),
    getTranslations({ locale: "en", namespace: "Notifications.payment" }),
  ]);
  const text = (key: "opened" | "openedText" | "problem" | "problemText" | "closed") => ({ bn: bn(key), en: en(key) });
  const courseOf = new Map(mine.state === "ok" ? mine.data.courses.map((course) => [course.id, course]) : []);

  // বন্ধ হওয়া কোর্স "আমার কোর্স"-এ থাকে না
  const isClosed = list.data.notifications.some(({ kind }) => kind === "courseClosed");
  const titleOf = new Map(isClosed ? (await getCourses())?.map(({ id, title }) => [id, title]) : []);

  return list.data.notifications.map((item): AppNotification => {
    const base = {
      id: item.id,
      kind: "payment" as const,
      createdAt: item.createdAt,
      read: item.isRead,
      joinHref: null,
      notice: null,
    };
    if (item.kind === "proofRejected")
      return { ...base, title: text("problem"), detail: text("problemText"), href: routes.paymentResult(item.orderId) };
    if (item.kind === "courseClosed") {
      const title = titleOf.get(item.courseId);
      const detail = title
        ? { bn: bn("closedText", { course: title.bn }), en: en("closedText", { course: title.en || title.bn }) }
        : { bn: bn("closedTextShort"), en: en("closedTextShort") };
      return { ...base, title: text("closed"), detail, href: routes.payments };
    }
    const course = courseOf.get(item.courseId);
    return {
      ...base,
      title: text("opened"),
      detail: course?.title ?? text("openedText"),
      href: course ? routes.courseLearn(course.slug) : routes.enrolledCourses,
    };
  });
}

/** ঘণ্টা আর তার ছোট তালিকায়: আনা না গেলে ফাঁকা, বাকি page তবু চলে */
export const getBellNotifications = async () => (await getNotifications()) ?? [];

/** এই অর্ডারের না-পড়া খবর; অর্ডারের page খুললেই পড়া হয়ে যায় */
export async function getUnreadOfOrder(orderId: string): Promise<string[]> {
  if (!usesApi()) return [];
  const list = await loadNotifications();
  if (list.state !== "ok") return [];
  return list.data.notifications.flatMap((item) =>
    item.kind === "proofRejected" && item.orderId === orderId && !item.isRead ? [item.id] : [],
  );
}

/** কোর্স বন্ধের না-পড়া খবর, "আমার পেমেন্ট"-এর উপরে */
export async function getUnreadClosed(): Promise<{ id: string; text: LocalizedText }[]> {
  if (!usesApi()) return [];
  const list = await loadNotifications();
  if (list.state !== "ok") return [];
  const unread = new Set(list.data.notifications.flatMap((item) => (item.kind === "courseClosed" && !item.isRead ? [item.id] : [])));
  if (unread.size === 0) return [];
  return ((await getNotifications()) ?? []).flatMap(({ id, detail }) => (detail && unread.has(id) ? [{ id, text: detail }] : []));
}

/** কোর্স না থাকা user-এর portal আর ঘণ্টা নেই, তাই তাকে পেমেন্টের খবর জানায় header-এর menu */
export async function hasPaymentNews(): Promise<boolean> {
  const list = await loadNotifications();
  return list.state === "ok" && list.data.notifications.some((item) => item.kind !== "courseOpened" && !item.isRead);
}
