import type { AttemptList } from "@/lib/api/staff-types";
import { fromDhakaInput } from "@/lib/schedule-format";

// G-26-এর চারটা ঘর থেকে API-র কাছে পাঠানোর তথ্য, আর চাপার আগেই কী হবে তা বলা।

export const inEnglishDigits = (text: string) => text.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));

/** "২,৩০০" বা "2300"; পুরো টাকা না হলে null */
export function readTaka(text: string): number | null {
  const digits = inEnglishDigits(text).replace(/[\s,৳]/g, "");
  const taka = /^\d{1,7}$/.test(digits) ? Number(digits) : 0;
  return taka > 0 && taka <= 1_000_000 ? taka : null;
}

export type PaymentOutcome = "settled" | "underpaid" | "alreadyOwned";

/** API-ও একই হিসাব করে মেলায়; আলাদা হলে কিছু হয় না */
export function outcomeOf(taka: number, { totalTaka, ownsAll }: Pick<AttemptList["attempts"][number], "totalTaka" | "ownsAll">): PaymentOutcome {
  if (taka < totalTaka) return "underpaid";
  return ownsAll ? "alreadyOwned" : "settled";
}

/**
 * লেখা তথ্য আমাদের নিজের হিসাবের সাথে না মিললে চাপার পরে একবার জিজ্ঞেস করা হয় (D-329)। এটা শুধু সতর্ক করা,
 * API এসব তথ্য নেয়। সময়ের ঘরে সেকেন্ড নেই, তাই অর্ডারের সেই মিনিটেরটা আগের ধরা হয় না।
 */
export function doubtsOf(
  { taka, receivedAt }: { taka: number; receivedAt: string },
  { totalTaka, orderedAt }: Pick<AttemptList["attempts"][number], "totalTaka" | "orderedAt">,
) {
  return { isBefore: Date.parse(receivedAt) + 60_000 <= Date.parse(orderedAt), extraTaka: Math.max(0, taka - totalTaka) };
}

/** তারিখ আর সময়ের দুই ঘর মিলে; অসম্পূর্ণ হলে null */
export const readMoment = (date: string, time: string) => (date && time ? fromDhakaInput(`${date}T${time}`) : null);

/** Phone-এর ঘড়ি একটু এগিয়ে থাকতে পারে, API-ও এটুকু মানে */
export const isAhead = (iso: string) => Date.parse(iso) > Date.now() + 5 * 60_000;
