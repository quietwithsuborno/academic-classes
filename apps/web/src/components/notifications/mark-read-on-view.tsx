"use client";

import { useEffect } from "react";
import { mockMarkNotificationRead } from "@/lib/mock-data/notifications-actions";

/**
 * নোটিশের পুরো পাতা সরাসরি খুললে (dashboard-এর নোটিশ box, link) "পড়া হয়েছে" চিহ্ন। Server component cookie
 * বসাতে পারে না, তাই একবার server action; cookie বদলালে উপরের ঘণ্টার সংখ্যা নিজে কমে।
 */
export function MarkReadOnView({ id }: { id: string }) {
  useEffect(() => {
    void mockMarkNotificationRead(id);
  }, [id]);
  return null;
}
