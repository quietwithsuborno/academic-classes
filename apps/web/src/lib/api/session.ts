import { cache } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import createClient from "openapi-fetch";
import type { paths } from "./schema";

// আসল login কার, server-এ (1-8)। env `API_ORIGIN` না থাকলে (যেমন Vercel-এর demo) API নেই, তখন আগের mock login চলে।

type SessionAnswer = paths["/api/v1/auth/session"]["get"]["responses"]["200"]["content"]["application/json"];

/** API-তে login হয় কি না; না হলে mock */
export function usesApi(): boolean {
  return Boolean(process.env.API_ORIGIN);
}

/** Server থেকে API ডাকা, এই দর্শকের cookie সহ (mock-এর cookie বাদে) */
export async function serverApi() {
  const cookie = (await cookies())
    .getAll()
    .filter(({ name }) => !name.startsWith("mock_"))
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  return createClient<paths>({ baseUrl: process.env.API_ORIGIN, headers: { cookie }, cache: "no-store" });
}

/** কে login করা (প্রতি request-এ একবারই ডাকা হয়)। API না থাকলে null = mock। */
export const getSession = cache(async (): Promise<SessionAnswer | null> => {
  if (!usesApi()) return null;
  await connection(); // উত্তরটা এই request-এর, আগে থেকে বানানো page-এ বসার না
  const api = await serverApi();
  try {
    const { data } = await api.GET("/api/v1/auth/session", { signal: AbortSignal.timeout(5000) });
    if (data) return data;
    console.error("The API did not say who is logged in");
  } catch (error) {
    console.error("The API cannot be reached", error);
  }
  // API বন্ধ থাকলেও public page চলুক
  return { user: null, endReason: null };
});
