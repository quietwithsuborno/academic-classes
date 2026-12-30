"use client";

import { useRouter } from "next/navigation";
import { mockCheckOrder } from "@/lib/mock-data/orders-actions";
import { useUsesApi } from "@/components/auth/api-login";
import { useLookAgain } from "@/components/common/use-look-again";

/** Demo-তে bKash কতক্ষণ পরে উত্তর দেয় */
const MOCK_ANSWER_MS = 6000;
/** কোর্স চালু হতে সাধারণত এক-দুই সেকেন্ড */
const OPENING_MS = 3000;
/** মানুষ মিলিয়ে দেখে, তাই ঘন ঘন দেখার দরকার নেই */
const REVIEW_MS = 30_000;

// C-04 "মেলানো হচ্ছে" (PU-B12) আর "কোর্স চালু হচ্ছে": page নিজে থেকে বদলায় — কিছুক্ষণ পরপর নতুন অবস্থা server থেকে।
// অবস্থা বদলালে page এটা আর দেখায় না, তখন থামে। কিছু দেখায় না।
export function OrderChecker({ orderId }: { orderId: string }) {
  const router = useRouter();
  const usesApi = useUsesApi();
  useLookAgain(
    async () => {
      if (!usesApi) await mockCheckOrder(orderId);
      router.refresh();
    },
    usesApi ? OPENING_MS : MOCK_ANSWER_MS,
  );
  return null;
}

/** "যাচাই চলছে": admin টাকা মেলালে reload ছাড়াই page বদলায়। Demo-তে মেলানোর কেউ নেই, তাই সেখানে বসে না। */
export function ReviewWatcher() {
  const router = useRouter();
  useLookAgain(() => router.refresh(), REVIEW_MS);
  return null;
}
