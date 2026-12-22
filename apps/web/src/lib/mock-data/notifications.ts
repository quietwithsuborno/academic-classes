// Mock নোটিফিকেশন (D-13, spec 11 Dec): ক্লাস, পরীক্ষা, রেজাল্ট, হোমওয়ার্ক, পেমেন্ট আর নোটিশ — সব এক জায়গায়।
// Backend এলে `/me/notifications` (+ পড়া হয়েছে চিহ্ন দেওয়ার API); এখন:
//   - নমুনা student-এর ৯টা (wireframe-এর মতো), সময় এখনকার সময় থেকে বানানো → শুধু `await connection()`-এর পরে ডাকা
//   - Admin-এর "সবার জন্য" নোটিশ সব student পায়; শিক্ষকের নোটিশ শুধু সেই কোর্সের student
//   - সফল পেমেন্টের অর্ডার থেকে "পেমেন্ট মিলেছে, কোর্স চালু হয়েছে" (C-04-এর বাকি কাজ)
//   - কোনটা পড়া হলো: `mock_notif_read` cookie (id-র তালিকা); নমুনার নিজের "পড়া" চিহ্নও থাকে

import { cookies } from "next/headers";
import { routes } from "@/config/site";
import type { AppNotification, LocalizedText, Notice, NoticeContent } from "@/lib/types";
import { getMockAccount } from "./auth";
import { getMockEnrolledCourses } from "./enrolled-courses";
import { MOCK_NOTIF_READ_COOKIE } from "./notifications-state";
import { getMockOrders } from "./orders";

export { MOCK_NOTIF_READ_COOKIE };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Seed = Omit<AppNotification, "createdAt" | "read"> & { ago: number; read: boolean; forSeedOnly: boolean };

const notice = (content: Omit<NoticeContent, "links" | "imageUrl" | "file" | "editedAt"> & Partial<NoticeContent>): NoticeContent => ({
  links: [],
  imageUrl: null,
  file: null,
  editedAt: null,
  ...content,
});

const tanvir: LocalizedText = { bn: "তানভীর হাসান", en: "Tanvir Hasan" };
const nusrat: LocalizedText = { bn: "নুসরাত জাহান", en: "Nusrat Jahan" };

function seeds(now: number): Seed[] {
  return [
    {
      id: "ntf_live",
      kind: "live-class",
      title: { bn: "লাইভ ক্লাস শুরু হয়েছে", en: "Live class has started" },
      detail: { bn: "এসএসসি পদার্থবিজ্ঞান · দ্রুতি, বেগ ও ত্বরণ", en: "SSC Physics · Speed, velocity and acceleration" },
      href: routes.courseLearn("ssc-physics-full-course"),
      joinHref: routes.courseLearn("ssc-physics-full-course"),
      notice: null,
      ago: 5 * MINUTE,
      read: false,
      forSeedOnly: true,
    },
    {
      id: "ntf_result",
      kind: "result",
      title: { bn: "রেজাল্ট প্রকাশ হয়েছে", en: "Result published" },
      detail: { bn: "ভৌত রাশি ও পরিমাপ পরীক্ষা", en: "Physical quantities and measurement exam" },
      href: routes.results,
      joinHref: null,
      notice: null,
      ago: 2 * HOUR,
      read: false,
      forSeedOnly: true,
    },
    {
      id: "ntc_3",
      kind: "notice",
      title: { bn: "কালকের ক্লাস রাত ৯টার বদলে ১০টায় হবে", en: "Tomorrow's class moves from 9 PM to 10 PM" },
      detail: null,
      href: routes.notice("ntc_3"),
      joinHref: null,
      notice: notice({
        author: { kind: "teacher", teacherName: tanvir, courseSlug: "ssc-physics-full-course" },
        body: {
          bn: "অনিবার্য কারণে কালকের ক্লাস এক ঘণ্টা পিছিয়ে রাত ১০টায় হবে। ক্লাসের link একই থাকবে।",
          en: "Due to an unavoidable reason, tomorrow's class moves one hour later to 10 PM. The class link stays the same.",
        },
        urgent: false,
        editedAt: new Date(now - 30 * MINUTE).toISOString(),
        links: [{ label: { bn: "রুটিন দেখো", en: "See routine" }, href: routes.routine }],
      }),
      ago: 3 * HOUR,
      read: false,
      forSeedOnly: false,
    },
    {
      id: "ntc_2",
      kind: "notice",
      title: { bn: "শুক্রবার সব কোর্সের ক্লাস বন্ধ থাকবে", en: "All classes are off on Friday" },
      detail: null,
      href: routes.notice("ntc_2"),
      joinHref: null,
      notice: notice({
        author: { kind: "admin" },
        body: {
          bn: "বিজয় দিবস উপলক্ষে শুক্রবার কোনো লাইভ ক্লাস বা পরীক্ষা হবে না। রেকর্ড করা ক্লাস দেখা যাবে।",
          en: "There will be no live class or exam on Friday for Victory Day. Recorded classes stay available.",
        },
        urgent: true,
      }),
      ago: 5 * HOUR,
      read: false,
      forSeedOnly: false,
    },
    {
      id: "ntf_hw_graded",
      kind: "homework-graded",
      title: { bn: "হোমওয়ার্ক দেখা হয়েছে: ১৮/২০", en: "Homework checked: 18/20" },
      detail: { bn: "সমীকরণের সমাধান · শিক্ষক মন্তব্য করেছেন", en: "Solving equations · Teacher left a comment" },
      href: routes.homework,
      joinHref: null,
      notice: null,
      ago: 22 * HOUR,
      read: true,
      forSeedOnly: true,
    },
    {
      id: "ntf_hw_due",
      kind: "homework-due",
      title: { bn: "হোমওয়ার্ক জমা দেওয়ার ২৪ ঘণ্টা বাকি", en: "24 hours left to submit homework" },
      detail: { bn: "Tense-এর অনুশীলন · শেষ সময় আজ রাত ৯:০০", en: "Tense practice · Due today 9:00 PM" },
      href: routes.homework,
      joinHref: null,
      notice: null,
      ago: 24 * HOUR,
      read: true,
      forSeedOnly: true,
    },
    {
      id: "ntc_1",
      kind: "notice",
      title: { bn: "অধ্যায় ৪-এর নোট আপলোড করা হয়েছে", en: "Chapter 4 notes have been uploaded" },
      detail: null,
      href: routes.notice("ntc_1"),
      joinHref: null,
      notice: notice({
        author: { kind: "teacher", teacherName: nusrat, courseSlug: "ssc-general-math" },
        body: {
          bn: "অধ্যায় ৪-এর নোট নিচে দেওয়া হলো। ক্লাসের আগে একবার পড়ে এসো।",
          en: "Chapter 4 notes are attached below. Read them once before the class.",
        },
        urgent: false,
        links: [{ label: { bn: "ক্লাসের রেকর্ডিং দেখো", en: "Watch the class recording" }, href: routes.courseLearn("ssc-general-math") }],
        imageUrl: "/mock/courses/math.jpg",
        file: { name: "অধ্যায় ৪ নোট.pdf", sizeBytes: 2_400_000, url: "/mock/ebooks/sample.pdf" },
      }),
      ago: 30 * HOUR,
      read: true,
      forSeedOnly: false,
    },
    {
      id: "ntf_routine",
      kind: "routine-change",
      title: { bn: "রুটিন বদলেছে", en: "Routine changed" },
      detail: { bn: "এসএসসি সাধারণ গণিত · শনিবারের ক্লাস রবিবার", en: "SSC General Math · Saturday's class moves to Sunday" },
      href: routes.routine,
      joinHref: null,
      notice: null,
      ago: 32 * HOUR,
      read: true,
      forSeedOnly: true,
    },
    {
      id: "ntf_recording",
      kind: "recording",
      title: { bn: "লাইভ ক্লাসের রেকর্ডিং এসেছে", en: "Live class recording is ready" },
      detail: { bn: "এসএসসি পদার্থবিজ্ঞান · গতি", en: "SSC Physics · Motion" },
      href: routes.courseLearn("ssc-physics-full-course"),
      joinHref: null,
      notice: null,
      ago: 4 * DAY,
      read: true,
      forSeedOnly: true,
    },
    {
      id: "ntf_exam",
      kind: "new-exam",
      title: { bn: "নতুন পরীক্ষা দেওয়া হয়েছে", en: "New exam added" },
      detail: { bn: "অধ্যায় ৪ MCQ · ২০ ডিসেম্বর, রাত ৮:০০", en: "Chapter 4 MCQ · December 20, 8:00 PM" },
      href: routes.exams,
      joinHref: null,
      notice: null,
      ago: 6 * DAY,
      read: true,
      forSeedOnly: true,
    },
    {
      id: "ntc_0",
      kind: "notice",
      title: { bn: "প্রশ্ন থাকলে লাইভ ক্লাসে করো", en: "Ask your questions in the live class" },
      detail: null,
      href: routes.notice("ntc_0"),
      joinHref: null,
      notice: notice({
        author: { kind: "teacher", teacherName: tanvir, courseSlug: "ssc-physics-full-course" },
        body: {
          bn: "ক্লাসের শেষ ১০ মিনিট শুধু প্রশ্নের জন্য। আগে থেকে প্রশ্ন লিখে রাখো।",
          en: "The last 10 minutes of each class are only for questions. Write yours down beforehand.",
        },
        urgent: false,
      }),
      ago: 9 * DAY,
      read: true,
      forSeedOnly: false,
    },
  ];
}

function parseReadIds(value: string | undefined): Set<string> {
  return new Set((value ?? "").split(",").filter(Boolean));
}

export function serializeReadIds(ids: Iterable<string>): string {
  return [...new Set(ids)].join(",");
}

export async function getMockReadIds(): Promise<Set<string>> {
  return parseReadIds((await cookies()).get(MOCK_NOTIF_READ_COOKIE)?.value);
}

/**
 * এই student-এর সব নোটিফিকেশন, নতুন আগে (না-পড়া আগে রাখার কাজ UI-র)। Login না থাকলে ফাঁকা।
 * এখনকার সময় পড়ে — page/layout-এর `await connection()`-এর পরে।
 */
export async function getMockNotifications(): Promise<AppNotification[]> {
  const account = await getMockAccount();
  if (!account) return [];
  const now = Date.now();
  const isSeed = account.account === "student";
  const enrolled = new Set((await getMockEnrolledCourses()).map((course) => course.courseSlug));
  const readIds = await getMockReadIds();

  const fromSeeds = seeds(now)
    .filter((seed) => {
      if (seed.forSeedOnly) return isSeed;
      const author = seed.notice?.author;
      return author?.kind === "admin" || (author?.kind === "teacher" && enrolled.has(author.courseSlug));
    })
    .map((seed): AppNotification => ({
      id: seed.id,
      kind: seed.kind,
      title: seed.title,
      detail: seed.detail,
      href: seed.href,
      joinHref: seed.joinHref,
      notice: seed.notice,
      createdAt: new Date(now - seed.ago).toISOString(),
      read: seed.read || readIds.has(seed.id),
    }));

  // সফল পেমেন্ট → "পেমেন্ট মিলেছে, কোর্স চালু হয়েছে" (অর্ডারের সময়ে)
  const fromOrders = (await getMockOrders())
    .filter((order) => order.status === "paid")
    .map((order): AppNotification => {
      const id = `ntf_pay_${order.id}`;
      return {
        id,
        kind: "payment",
        title: { bn: "পেমেন্ট মিলেছে, কোর্স চালু হয়েছে", en: "Payment confirmed, course unlocked" },
        detail: { bn: `অর্ডার ${order.id}`, en: `Order ${order.id}` },
        createdAt: order.submittedAt ?? order.createdAt,
        // নমুনা অর্ডার আগে থেকেই পড়া; এই session-এ কেনা অর্ডার নতুন
        read: readIds.has(id) || Date.parse(order.createdAt) < now - 2 * DAY,
        href: routes.paymentResult(order.id),
        joinHref: null,
        notice: null,
      };
    });

  return [...fromSeeds, ...fromOrders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMockUnreadCount(): Promise<number> {
  return (await getMockNotifications()).filter((item) => !item.read).length;
}

/** Dashboard-এর নোটিশ box (D-B18): নোটিফিকেশনের নোটিশগুলোই, যাতে "পড়া" চিহ্ন এক জায়গায় */
export async function getMockNoticeList(limit: number): Promise<Notice[]> {
  return (await getMockNotifications())
    .flatMap((item): Notice[] =>
      item.notice ? [{ id: item.id, title: item.title, author: item.notice.author, publishedAt: item.createdAt, read: item.read }] : []
    )
    .slice(0, limit);
}

/** একটা নোটিফিকেশন (নোটিশের পুরো পাতা); না থাকলে বা এই student-এর না হলে null ("নোটিশটা আর নেই") */
export async function getMockNotification(id: string): Promise<AppNotification | null> {
  return (await getMockNotifications()).find((item) => item.id === id) ?? null;
}
