// C-01–C-04-এর Mock অবস্থা (Mock panel-এর client অংশও পড়ে, তাই এখানে `next/headers` নেই)।
//   mock_orders   = account-এর অর্ডার (JSON); না থাকলে account-এর নমুনা অর্ডার (`orders.ts`)
//   mock_purchase = client-কে সব screen দেখাতে: দাম বদলেছে, bKash বন্ধ, bKash-এর ফল কী হবে

export const MOCK_ORDERS_COOKIE = "mock_orders";
export const MOCK_PURCHASE_COOKIE = "mock_purchase";

/** bKash-এর page থেকে ফেরার পর কী হবে: সফল, উত্তর আসেনি (মেলানো হচ্ছে), হয়নি */
export const MOCK_BKASH_RESULTS = ["paid", "checking", "failed"] as const;
export type MockBkashResult = (typeof MOCK_BKASH_RESULTS)[number];

export type MockPurchaseSettings = { priceChanged: boolean; bkashDown: boolean; bkashResult: MockBkashResult };

const defaults: MockPurchaseSettings = { priceChanged: false, bkashDown: false, bkashResult: "paid" };

export function isMockBkashResult(value: unknown): value is MockBkashResult {
  return typeof value === "string" && (MOCK_BKASH_RESULTS as readonly string[]).includes(value);
}

/** Cookie-র লেখা: "checking,priceChanged,bkashDown" — ফল আর চালু থাকা flag */
export function parseMockPurchase(value: string | undefined): MockPurchaseSettings {
  if (!value) return defaults;
  const [result, ...flags] = value.split(",");
  return {
    bkashResult: isMockBkashResult(result) ? result : "paid",
    priceChanged: flags.includes("priceChanged"),
    bkashDown: flags.includes("bkashDown"),
  };
}

export function serializeMockPurchase(settings: MockPurchaseSettings): string {
  return [settings.bkashResult, settings.priceChanged && "priceChanged", settings.bkashDown && "bkashDown"]
    .filter(Boolean)
    .join(",");
}
