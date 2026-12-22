"use server";

import { cookies } from "next/headers";
import { isManualProofKind, normalizeManualProof } from "@/lib/payment-validation";
import type { PaymentOrder, PaymentStatus } from "@/lib/types";
import { MOCK_CART_COOKIE, MOCK_ENROLLED_COOKIE, getMockAccount } from "./auth";
import { mockCookieOptions as cookieOptions } from "./mock-session";
import { MOCK_ORDERS_COOKIE, cartTotal, getMockCartLines, getMockOrders, getMockPurchaseSettings } from "./orders";

// C-01–C-04-এর কাজ (mock)। Backend এলে: cart API, bKash Checkout (create → execute → query, Flow ১) আর
// ম্যানুয়াল পেমেন্টের API; Admin approve করলে কোর্স চালু। প্রতিটায় আগে login যাচাই।

async function saveOrders(orders: PaymentOrder[]) {
  (await cookies()).set(MOCK_ORDERS_COOKIE, JSON.stringify(orders), cookieOptions);
}

/** পরের অর্ডার নম্বর: সবচেয়ে বড়টার পরেরটা */
function nextOrderId(orders: PaymentOrder[]): string {
  const max = Math.max(1024, ...orders.map((order) => Number(order.id.replace(/\D/g, "")) || 0));
  return `AC-${max + 1}`;
}

/** কোর্স চালু (সফল পেমেন্ট): enrolled-এ যোগ, কার্ট থেকে সরানো; প্রথম কেনা হলে user এখন student (PU-B11) */
async function enroll(slugs: string[]) {
  const data = await getMockAccount();
  if (!data) return;
  const store = await cookies();
  store.set(MOCK_ENROLLED_COOKIE, [...new Set([...data.enrolled, ...slugs])].join(","), cookieOptions);
  store.set(MOCK_CART_COOKIE, data.cart.filter((slug) => !slugs.includes(slug)).join(","), cookieOptions);
}

async function removeFromCart(slugs: string[]) {
  const data = await getMockAccount();
  if (!data) return;
  (await cookies()).set(MOCK_CART_COOKIE, data.cart.filter((slug) => !slugs.includes(slug)).join(","), cookieOptions);
}

/** C-01 "সরাও" (PU-B03): নিশ্চিত করতে বলে না; ফিরিয়ে আনতে `mockAddToCart` */
export async function mockRemoveFromCart(courseSlug: string): Promise<void> {
  await removeFromCart([courseSlug]);
}

/**
 * C-02 bKash (PU-B06): কার্টের কেনা যায় এমন কোর্স নিয়ে অর্ডার; bKash-এর page থেকে ফেরার ফল Mock panel থেকে।
 * সফল হলে তবেই কোর্স চালু। ফেরত দেয় অর্ডার নম্বর (কিছু কেনার না থাকলে null)।
 */
export async function mockStartBkash(): Promise<string | null> {
  const data = await getMockAccount();
  const settings = await getMockPurchaseSettings();
  if (!data || settings.bkashDown) return null;
  const lines = (await getMockCartLines()).filter((line) => line.available);
  if (lines.length === 0) return null;
  const orders = await getMockOrders();
  const status: PaymentStatus = settings.bkashResult;
  const order: PaymentOrder = {
    id: nextOrderId(orders),
    courseSlugs: lines.map((line) => line.course.slug),
    amount: cartTotal(lines),
    method: "bkash",
    status,
    createdAt: new Date().toISOString(),
    submittedAt: null,
    transactionId: status === "paid" ? `BK${Date.now().toString(36).toUpperCase().slice(-8)}` : null,
    proof: null,
    rejectReason: null,
  };
  await saveOrders([order, ...orders]);
  if (status === "paid") await enroll(order.courseSlugs);
  return order.id;
}

/** "মেলানো হচ্ছে" অর্ডারের খোঁজ (PU-B12): mock-এ bKash পরে সফল জানায় */
export async function mockCheckOrder(orderId: string): Promise<PaymentStatus | null> {
  const orders = await getMockOrders();
  const order = orders.find((item) => item.id === orderId);
  if (!order) return null;
  if (order.status !== "checking") return order.status;
  const transactionId = `BK${Date.now().toString(36).toUpperCase().slice(-8)}`;
  await saveOrders(orders.map((item) => (item.id === orderId ? { ...item, status: "paid", transactionId } : item)));
  await enroll(order.courseSlugs);
  return "paid";
}

/**
 * C-03 জমা (PU-B09, B10, B14): তথ্য আবার যাচাই; নতুন অর্ডার (কার্টের কোর্স কার্ট থেকে সরে) অথবা মেলেনি এমন
 * অর্ডারে নতুন জমা (টাকা আবার না)। অবস্থা "যাচাই চলছে"। ভুল হলে null।
 */
export async function mockSubmitManual(kind: string, value: string, retryOrderId?: string): Promise<string | null> {
  const data = await getMockAccount();
  if (!data || !isManualProofKind(kind)) return null;
  const proofValue = normalizeManualProof(kind, String(value));
  if (!proofValue) return null;
  const orders = await getMockOrders();
  const proof = { kind, value: proofValue };
  const submittedAt = new Date().toISOString();

  if (retryOrderId) {
    const order = orders.find((item) => item.id === retryOrderId && item.status === "rejected");
    if (!order) return null;
    await saveOrders(
      orders.map((item) => (item.id === order.id ? { ...item, status: "reviewing", proof, submittedAt, rejectReason: null } : item))
    );
    return order.id;
  }

  const lines = (await getMockCartLines()).filter((line) => line.available);
  if (lines.length === 0) return null;
  const order: PaymentOrder = {
    id: nextOrderId(orders),
    courseSlugs: lines.map((line) => line.course.slug),
    amount: cartTotal(lines),
    method: "manual",
    status: "reviewing",
    createdAt: submittedAt,
    submittedAt,
    transactionId: null,
    proof,
    rejectReason: null,
  };
  await saveOrders([order, ...orders]);
  await removeFromCart(order.courseSlugs);
  return order.id;
}
