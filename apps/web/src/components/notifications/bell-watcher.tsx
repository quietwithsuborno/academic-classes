"use client";

import { useRouter } from "next/navigation";
import { useLookAgain } from "@/components/common/use-look-again";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";

const LOOK_MS = 30_000;

/**
 * নতুন খবর এলে ঘণ্টা reload ছাড়াই বদলায়। প্রতিবার শুধু তালিকাটা আনে; না-পড়ার সংখ্যা page-এর সাথে না মিললে তবেই পুরো page
 * নতুন করে। Page-এ একবারই বসে, ঘণ্টা mobile আর desktop-এ দুটো হলেও।
 */
export function BellWatcher({ unread }: { unread: number }) {
  const router = useRouter();
  useLookAgain(async () => {
    const answer = await ask(api.GET("/api/v1/me/notifications", { signal: answerTime() }));
    if (answer.ok && answer.data.notifications.filter((item) => !item.isRead).length !== unread) router.refresh();
  }, LOOK_MS);
  return null;
}
