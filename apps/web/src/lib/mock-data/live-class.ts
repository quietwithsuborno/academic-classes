import { cookies } from "next/headers";
import { maskPhones } from "@/lib/live-chat";
import type { LiveChatMessage } from "@/lib/types";
import { MOCK_LIVE_COOKIE, parseMockLive, type MockLiveSettings } from "./live-class-state";

export * from "./live-class-state";

// D-15 লাইভ ক্লাসের mock (backend আর Socket.IO আসা পর্যন্ত)।
// ক্লাসের অবস্থা আসল সময় থেকে (রুটিনের `ssc-phy-l7` সবসময় এখন চলছে); client-কে অন্য অবস্থা দেখাতে Mock panel থেকে
// বদলানো যায় (`mock_live` cookie): শুরুর আগে, শিক্ষকের দেরি, পিছিয়েছে, শেষ, আর চ্যাট বন্ধ / ভিডিও আসছে না।
// চ্যাটের মেসেজ নমুনা; নাম কাল্পনিক। Backend এলে: `/live/:lectureId` (অবস্থা) আর Socket.IO-র চ্যাট।

export async function getMockLiveSettings(): Promise<MockLiveSettings> {
  return parseMockLive((await cookies()).get(MOCK_LIVE_COOKIE)?.value);
}

/** কতজন দেখছে (নমুনা) */
export const MOCK_LIVE_VIEWERS = 120;

/** ভিডিও: নমুনা YouTube ভিডিও (আসলে unlisted YouTube Live, LC-B05) */
export const MOCK_LIVE_VIDEO_URL = "https://www.youtube.com/watch?v=YE7VzlLtp-4";

/** পিছিয়ে যাওয়া ক্লাস (LC-B04): দুই দিন পরে একই সময়ে, শিক্ষকের লেখা কারণ */
export const MOCK_POSTPONE = {
  days: 2,
  reason: { bn: "শিক্ষক অসুস্থ, তাই আজকের ক্লাস পিছিয়ে দেওয়া হলো। দুঃখিত।", en: "The teacher is unwell, so today's class has been moved. Sorry." },
};

/** শিক্ষকের আটকে রাখা মেসেজ (LC-B07) */
export const MOCK_PINNED = "আজকের অঙ্ক বইয়ের ৭২ পৃষ্ঠায়।";

/** এই ক্লাসের আগের মেসেজ (পরে ঢুকলেও দেখা যায়, LC-B07); student-এর লেখা অনুবাদ হয় না */
export function getMockLiveMessages(teacherName: string, myName: string): LiveChatMessage[] {
  const messages: LiveChatMessage[] = [
    { id: "m1", author: "সাদিয়া", role: "student", text: "আসসালামু আলাইকুম স্যার", question: false },
    { id: "m2", author: "রাফি", role: "student", text: "আগের ক্লাসের হোমওয়ার্ক কি আজ দেখবেন?", question: true },
    { id: "m3", author: "তানভীর", role: "student", text: "স্যার, শব্দ পরিষ্কার শোনা যাচ্ছে।", question: false },
    { id: "m4", author: "মিম", role: "student", text: "আমার নম্বর 01712345678, নোট পাঠাবেন? www.example.com", question: false },
    { id: "m5", author: "নুসরাত", role: "student", text: "ত্বরণ শূন্য হলে কি বস্তুটা থেমে থাকবে?", question: true },
    { id: "m6", author: teacherName, role: "teacher", text: "না, সমবেগে চলতে পারে। এখনই বোঝাচ্ছি।", question: false, replyTo: "নুসরাত" },
    { id: "m7", author: myName, role: "me", text: "বুঝেছি স্যার, ধন্যবাদ!", question: false },
  ];
  // Student-এর লেখায় মোবাইল নম্বর ঢাকা (LC-B10); backend এলে server-ই ঢেকে পাঠাবে
  return messages.map((message) => (message.role === "teacher" ? message : { ...message, text: maskPhones(message.text) }));
}
