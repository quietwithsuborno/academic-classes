"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useUsesApi } from "@/components/auth/api-login";
import { api } from "@/lib/api/client";
import { answerTime, ask } from "@/lib/api/staff-call";
import { mockMarkAllNotificationsRead, mockMarkNotificationRead } from "@/lib/mock-data/notifications-actions";

/** "পড়া হয়েছে" (D-13); `id` ছাড়া সবগুলো। না হলেও page চলে, শুধু সংখ্যাটা থেকে যায়। */
export function useMarkRead() {
  const usesApi = useUsesApi();
  const router = useRouter();
  return useCallback(
    async (id?: string) => {
      // Demo-তে server action cookie বদলায়, তাই page নিজে নতুন হয়
      if (!usesApi) return id ? mockMarkNotificationRead(id) : mockMarkAllNotificationsRead();
      const answer = await ask(
        api.POST("/api/v1/me/notifications/read", { body: id ? { id } : {}, signal: answerTime() }),
      );
      if (answer.ok) router.refresh();
    },
    [usesApi, router],
  );
}
