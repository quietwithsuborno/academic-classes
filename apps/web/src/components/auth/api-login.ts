"use client";

import { createContext, useContext } from "react";
import { api } from "@/lib/api/client";

/** API-তে আসল login হয় কি না; না হলে (Vercel-এর demo) mock login */
export const UsesApiContext = createContext(false);
export const useUsesApi = () => useContext(UsesApiContext);

/** Google-এ যাওয়া; শেষে একই page-এ ফেরে, ঠিকানায় `?login=<ফল>` নিয়ে */
export function goToGoogle() {
  const { origin, pathname, search } = window.location;
  const start = new URL("/api/v1/auth/google/start", origin);
  start.searchParams.set("returnTo", pathname + search);
  window.location.assign(start);
}

/** `?login=<ফল>` পড়া আর ঠিকানা থেকে মোছা, যাতে reload বা share করা link-এ আবার না আসে */
export function takeLoginOutcome(): string | null {
  const url = new URL(window.location.href);
  const outcome = url.searchParams.get("login");
  if (outcome === null) return null;
  url.searchParams.delete("login");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  return outcome;
}

/** API-তে logout; session-এর cookie-ও মোছে। Network না থাকলে false: তখনও login করা, তাই page বদলায় না। */
export async function endApiSession(): Promise<boolean> {
  try {
    return (await api.POST("/api/v1/auth/logout")).response.ok;
  } catch {
    return false;
  }
}
