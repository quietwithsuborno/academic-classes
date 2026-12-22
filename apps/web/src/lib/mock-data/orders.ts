import { cookies } from "next/headers";
import type { Course, PaymentOrder } from "@/lib/types";
import { getMockAccount, type MockAccount } from "./auth";
import { getMockCourses } from "./courses";
import { MOCK_ORDERS_COOKIE, MOCK_PURCHASE_COOKIE, parseMockPurchase, type MockPurchaseSettings } from "./purchase-state";

export * from "./purchase-state";

// C-01–C-04-এর mock: কার্টের লাইন আর অর্ডার (backend আর bKash আসা পর্যন্ত)।
// Backend এলে: `/cart` আর `/me/orders`; দাম server থেকে, অর্ডার তৈরির মুহূর্তের (PU-B06)।

/** নমুনা অর্ডার: student-এর চার রকম অবস্থা (wireframe 29, আমার পেমেন্ট); নতুন user-এর কিছু নেই */
const seedOrders: Record<MockAccount, PaymentOrder[]> = {
  user: [],
  student: [
    {
      id: "AC-1024",
      courseSlugs: ["ssc-chemistry-full-course"],
      amount: 1200,
      method: "manual",
      status: "reviewing",
      createdAt: "2026-12-08T14:20:00+06:00",
      submittedAt: "2026-12-08T21:15:00+06:00",
      transactionId: null,
      proof: { kind: "transactionId", value: "8N7A6B5C4D" },
      rejectReason: null,
    },
    {
      id: "AC-1019",
      courseSlugs: ["hsc-chemistry-1st-paper"],
      amount: 2300,
      method: "manual",
      status: "rejected",
      createdAt: "2026-12-02T20:05:00+06:00",
      submittedAt: "2026-12-02T20:05:00+06:00",
      transactionId: null,
      proof: { kind: "lastDigits", value: "4521" },
      rejectReason: {
        bn: "এই নম্বর থেকে ৳২,৩০০ পাঠানোর কোনো লেনদেন পাওয়া যায়নি। Transaction ID দিলে সহজে মেলানো যায়।",
        en: "We found no ৳2,300 payment from this number. A Transaction ID makes it easier to match.",
      },
    },
    {
      id: "AC-0987",
      courseSlugs: ["ssc-physics-full-course"],
      amount: 1500,
      method: "bkash",
      status: "paid",
      createdAt: "2026-11-20T19:10:00+06:00",
      submittedAt: null,
      transactionId: "BK7Q2M9X4L",
      proof: null,
      rejectReason: null,
    },
    {
      id: "AC-0980",
      courseSlugs: ["ssc-physics-full-course"],
      amount: 1500,
      method: "bkash",
      status: "failed",
      createdAt: "2026-11-18T18:40:00+06:00",
      submittedAt: null,
      transactionId: null,
      proof: null,
      rejectReason: null,
    },
  ],
};

function parseOrders(value: string | undefined): PaymentOrder[] | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as PaymentOrder[]) : null;
  } catch {
    return null;
  }
}

/** Account-এর সব অর্ডার, নতুন আগে (PU-B15); visitor-এ ফাঁকা */
export async function getMockOrders(): Promise<PaymentOrder[]> {
  const data = await getMockAccount();
  if (!data) return [];
  const orders = parseOrders((await cookies()).get(MOCK_ORDERS_COOKIE)?.value) ?? seedOrders[data.account];
  return [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getMockOrder(orderId: string): Promise<PaymentOrder | null> {
  return (await getMockOrders()).find((order) => order.id === orderId) ?? null;
}

export async function getMockPurchaseSettings(): Promise<MockPurchaseSettings> {
  return parseMockPurchase((await cookies()).get(MOCK_PURCHASE_COOKIE)?.value);
}

/** কার্টের একটা কোর্স: এখনকার দাম, কার্টে রাখার সময়ের দাম (বদলালে, PU-B04), কেনা যায় কি না */
export type CartLine = { course: Course; price: number; previousPrice: number | null; available: boolean };

/**
 * কার্টের লাইন (PU-B02, B04): কেনা হয়ে গেছে বা ফ্রি কোর্স নিজে থেকে বাদ। Mock panel-এর "দাম বদলেছে" চালু থাকলে
 * প্রথম কোর্সের দাম ৳২০০ বেশি, আর দুই বা বেশি কোর্স থাকলে শেষটা "এখন আর কেনা যাচ্ছে না"।
 */
export async function getMockCartLines(): Promise<CartLine[]> {
  const data = await getMockAccount();
  if (!data) return [];
  const settings = await getMockPurchaseSettings();
  const courses = getMockCourses();
  const lines = data.cart
    .filter((slug) => !data.enrolled.includes(slug))
    .flatMap((slug) => {
      const course = courses.find((item) => item.slug === slug);
      return course && course.price > 0 ? [{ course, price: course.price, previousPrice: null, available: true }] : [];
    });
  if (!settings.priceChanged || lines.length === 0) return lines;
  return lines.map((line, index) => {
    if (index === 0) return { ...line, price: line.price + 200, previousPrice: line.price };
    if (index === lines.length - 1) return { ...line, available: false };
    return line;
  });
}

/** কেনা যায় এমন লাইনের মোট (বন্ধ কোর্স মোটে ধরা হয় না, PU-B04) */
export function cartTotal(lines: CartLine[]): number {
  return lines.filter((line) => line.available).reduce((sum, line) => sum + line.price, 0);
}
