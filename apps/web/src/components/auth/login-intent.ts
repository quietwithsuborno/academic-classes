"use client";

import { useEffect, useEffectEvent } from "react";

/**
 * যে কাজ করতে গিয়ে login চাওয়া হলো; login হলে নিজে থেকে চলে (A-B03, D-118)। Function না, শুধু নাম আর তথ্য:
 * Google-এ গেলে page বদলায়, তখন function হারিয়ে যায় (F-1)।
 */
export type LoginIntent =
  | { type: "cart.add"; courseSlug: string }
  | { type: "cart.buy"; courseSlug: string; path: string }
  | { type: "course.enrollFree"; courseSlug: string }
  | { type: "video.open"; lectureId: string; title: string }
  | { type: "goTo"; path: string }
  /** শুধু একই page-এ থাকা */
  | { type: "stay" };

const STORAGE_KEY = "login-intent";
/** Google-এ যাওয়া-আসার সময়; API-র login-এর চেষ্টাও ১০ মিনিট টেকে */
const KEEP_MS = 10 * 60 * 1000;

/** Google-এ যাওয়ার আগে লেখা; null = সাধারণ login। sessionStorage শুধু এই tab-এর। */
export function saveLoginIntent(intent: LoginIntent | null) {
  try {
    if (intent) sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ intent, until: Date.now() + KEEP_MS }));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage বন্ধ থাকলে login তবু হয়, শুধু কাজটা নিজে থেকে চলে না
  }
}

/** ফিরে এসে একবারই পড়া যায় */
export function takeLoginIntent(): LoginIntent | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as { intent?: unknown; until?: unknown } | null;
    sessionStorage.removeItem(STORAGE_KEY);
    if (!saved || typeof saved.until !== "number" || saved.until < Date.now()) return null;
    return isLoginIntent(saved.intent) ? saved.intent : null;
  } catch {
    return null;
  }
}

function isLoginIntent(value: unknown): value is LoginIntent {
  if (typeof value !== "object" || value === null) return false;
  const fields = value as Record<string, unknown>;
  const isText = (name: string) => typeof fields[name] === "string";
  const isPath = () => isText("path") && /^\/(?![/\\])/.test(fields.path as string);
  switch (fields.type) {
    case "cart.add":
    case "course.enrollFree":
      return isText("courseSlug");
    case "cart.buy":
      return isText("courseSlug") && isPath();
    case "video.open":
      return isText("lectureId") && isText("title");
    case "goTo":
      return isPath();
    case "stay":
      return true;
    default:
      return false;
  }
}

/** কাজটা যে অংশের (যেমন কেনার card), সে একটু পরে mount হতে পারে (streaming), তাই এতক্ষণ অপেক্ষা */
const WAIT_MS = 15_000;
const runners = new Set<(intent: LoginIntent) => boolean>();
let waiting: { intent: LoginIntent; until: number } | null = null;

/** Login শেষ: কাজটা যার, তাকে দেওয়া */
export function releaseLoginIntent(intent: LoginIntent) {
  waiting = null;
  for (const run of runners) if (run(intent)) return;
  waiting = { intent, until: Date.now() + WAIT_MS };
}

/** `run`: নিজের কাজ হলে করে true, অন্যের হলে false */
export function useLoginIntent(run: (intent: LoginIntent) => boolean) {
  const runLatest = useEffectEvent(run);
  useEffect(() => {
    const runner = (intent: LoginIntent) => runLatest(intent);
    runners.add(runner);
    // Effect-এর ভেতরে flushSync চলে না (কার্টে যোগ), তাই ঠিক পরেই
    queueMicrotask(() => {
      if (!waiting || !runners.has(runner)) return;
      const { intent, until } = waiting;
      if (until < Date.now() || runner(intent)) waiting = null;
    });
    return () => {
      runners.delete(runner);
    };
  }, []);
}
