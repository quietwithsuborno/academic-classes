"use server";

import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { loadAttempts, loadPayments, type PaymentQuery } from "@/lib/api/staff";
import { type AttemptPage, buildAttempts, buildPayments, type PaymentRow } from "./payment-rows";

// "আরও দেখুন" আর তালিকা নতুন করে আনা। কে কী দেখতে পারেন তা API দেখে; না পারলে বা না এলে null।

async function currentLocale() {
  const locale = await getLocale();
  return isLocale(locale) ? locale : defaultLocale;
}

/** `after` ছাড়া: শুরু থেকে */
export async function fetchAttempts(after?: string): Promise<AttemptPage | null> {
  const list = await loadAttempts(after);
  return list && buildAttempts(list, await currentLocale());
}

export async function fetchPayments(query: PaymentQuery, after: string): Promise<{ rows: PaymentRow[]; more: boolean } | null> {
  const list = await loadPayments({ ...query, after });
  return list && { rows: await buildPayments(list, await currentLocale()), more: list.more };
}
