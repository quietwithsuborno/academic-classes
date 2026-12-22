// D-15 লাইভ ক্লাসের Mock অবস্থা (Mock panel-এর client অংশও পড়ে, তাই এখানে `next/headers` নেই)।
// ক্লাসের অবস্থা আসল সময় থেকে; client-কে অন্য অবস্থা দেখাতে Mock panel থেকে বদলানো যায় (`mock_live` cookie)।

export const MOCK_LIVE_COOKIE = "mock_live";

export const MOCK_LIVE_STATES = ["auto", "before", "late", "postponed", "live", "ended"] as const;
export type MockLiveState = (typeof MOCK_LIVE_STATES)[number];

export type MockLiveSettings = { state: MockLiveState; chatClosed: boolean; videoFail: boolean };

const defaults: MockLiveSettings = { state: "auto", chatClosed: false, videoFail: false };

export function isMockLiveState(value: unknown): value is MockLiveState {
  return typeof value === "string" && (MOCK_LIVE_STATES as readonly string[]).includes(value);
}

/** Cookie-র লেখা: "postponed,chatClosed" — অবস্থা আর চালু থাকা flag */
export function parseMockLive(value: string | undefined): MockLiveSettings {
  if (!value) return defaults;
  const [state, ...flags] = value.split(",");
  return {
    state: isMockLiveState(state) ? state : "auto",
    chatClosed: flags.includes("chatClosed"),
    videoFail: flags.includes("videoFail"),
  };
}

export function serializeMockLive(settings: MockLiveSettings): string {
  return [settings.state, settings.chatClosed && "chatClosed", settings.videoFail && "videoFail"].filter(Boolean).join(",");
}
