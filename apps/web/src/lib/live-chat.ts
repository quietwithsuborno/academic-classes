// D-15 লাইভ ক্লাসের চ্যাটের নিয়ম (LC-B10)। Student-রা বেশির ভাগ ১৮-র নিচে, তাই মোবাইল নম্বর ঢাকা থাকে আর লেখার
// link চাপা যায় না (আমরা কখনো লেখাকে link বানাই না, শুধু সাধারণ লেখা দেখাই)।
// Backend এলে একই কাজ server-এও হবে; এখানকারটা শুধু mock-এর জন্য।

/** বাংলাদেশের মোবাইল নম্বর (01XXXXXXXXX, +880…, বাংলা অঙ্কেও; মাঝে space বা - থাকলেও) */
const PHONE = /(?:\+?(?:88|৮৮))?[0০][1১][3-9৩-৯](?:[\s-]?[0-9০-৯]){8}/g;

export function maskPhones(text: string): string {
  return text.replace(PHONE, "•••••••••••");
}

/** ICU-র `{count}`-এর মতো জায়গায় মান বসানো (client-এ, লেখা server থেকে `t.raw` দিয়ে আসে) */
export function fillTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
