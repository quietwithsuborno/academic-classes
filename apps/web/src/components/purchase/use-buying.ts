"use client";

import { useState } from "react";
import { useUsesApi } from "@/components/auth/api-login";
import { api } from "@/lib/api/client";
import { answerTime, ask, type StaffErrorCode } from "@/lib/api/staff-call";
import { mockAddToCart, mockEnrollFree } from "@/lib/mock-data/auth-actions";
import { mockRemoveFromCart, mockSubmitManual } from "@/lib/mock-data/orders-actions";
import { normalizeManualProof } from "@/lib/payment-validation";
import { PressKeys } from "@/lib/press-keys";
import type { ManualProofKind } from "@/lib/types";

/** API কোর্স চেনে id দিয়ে, demo চেনে নাম (slug) দিয়ে */
export type CourseRef = { id: string; slug: string };

/** `messages`-এর `Purchase.problems`-এর key */
export type BuyingProblem =
  | "failed"
  | "priceChanged"
  | "notForSale"
  | "alreadyHave"
  | "closed"
  | "tooMany"
  | "orderClosed"
  | "alreadySent";

const problemOf: Partial<Record<StaffErrorCode, BuyingProblem>> = {
  PRICE_CHANGED: "priceChanged",
  COURSE_NOT_FOR_SALE: "notForSale",
  ALREADY_HAVE_COURSE: "alreadyHave",
  BUYING_CLOSED: "closed",
  TOO_MANY_OPEN_ORDERS: "tooMany",
  ORDER_CLOSED: "orderClosed",
  PROOF_PENDING: "alreadySent",
};

export type Outcome<T> = { ok: true; data: T } | { ok: false; problem: BuyingProblem };

async function call<T>(request: Parameters<typeof ask<T>>[0]): Promise<Outcome<T>> {
  const answer = await ask<T>(request);
  if (answer.ok) return answer;
  return { ok: false, problem: (answer.code && problemOf[answer.code]) || "failed" };
}

const done = async (work: Promise<void>): Promise<Outcome<unknown>> => {
  await work;
  return { ok: true, data: null };
};

/** টাকা কোন নম্বরে পাঠাবে (শুধু API-তে); কোনটা দেখানো হলো API তা মনে রাখে */
export const fetchPayNumbers = (orderId: string) =>
  call(api.POST("/api/v1/me/orders/{id}/instructions", { params: { path: { id: orderId } }, signal: answerTime() }));

/**
 * কেনার page-এ চাপলে যা হয়: `API_ORIGIN` থাকলে browser থেকে আসল API, না থাকলে demo-র mock। ফল দুই জায়গায় একই রকম,
 * তাই component-কে জানতে হয় না কোনটা চলছে। তথ্য পড়া হয় server-এ, `lib/buying.ts`-এ।
 */
export function useBuying() {
  const usesApi = useUsesApi();
  const [keys] = useState(() => new PressKeys());

  return {
    addToCart: ({ id, slug }: CourseRef): Promise<Outcome<unknown>> =>
      usesApi
        ? call(api.PUT("/api/v1/me/cart/{courseId}", { params: { path: { courseId: id } }, signal: answerTime() }))
        : done(mockAddToCart(slug)),

    removeFromCart: ({ id, slug }: CourseRef): Promise<Outcome<unknown>> =>
      usesApi
        ? call(api.DELETE("/api/v1/me/cart/{courseId}", { params: { path: { courseId: id } }, signal: answerTime() }))
        : done(mockRemoveFromCart(slug)),

    takeFree: ({ id, slug }: CourseRef): Promise<Outcome<unknown>> =>
      usesApi
        ? call(api.POST("/api/v1/me/courses", { body: { courseId: id }, signal: answerTime() }))
        : done(mockEnrollFree(slug)),

    /** শুধু API-তে: demo-তে অর্ডার হয় টাকার তথ্য দিলে */
    makeOrder: (courses: { courseId: string; priceTaka: number }[]) =>
      call(
        api.POST("/api/v1/me/orders", {
          params: { header: { "Idempotency-Key": keys.for(courses) } },
          body: { courses },
          signal: answerTime(),
        }),
      ),

    /** ফেরত অর্ডারের id; `orderId` ছাড়া (demo-র নতুন অর্ডার) এখানেই অর্ডার হয় */
    sendProof: async (
      orderId: string | null,
      { kind, value, numberId }: { kind: ManualProofKind; value: string; numberId: string | null },
    ): Promise<Outcome<string>> => {
      if (!usesApi) {
        const id = await mockSubmitManual(kind, value, orderId ?? undefined);
        return id ? { ok: true, data: id } : { ok: false, problem: "failed" };
      }
      const proof = normalizeManualProof(kind, value);
      if (!orderId || !proof) return { ok: false, problem: "failed" };
      const field = { transactionId: "transactionId", sender: "senderPhone", lastDigits: "lastDigits" } as const;
      const body = { [field[kind]]: proof, ...(numberId && { numberId }) };
      const answer = await call(
        api.POST("/api/v1/me/orders/{id}/proof", {
          params: { path: { id: orderId }, header: { "Idempotency-Key": keys.for({ orderId, body }) } },
          body,
          signal: answerTime(),
        }),
      );
      return answer.ok ? { ok: true, data: orderId } : answer;
    },
  };
}
