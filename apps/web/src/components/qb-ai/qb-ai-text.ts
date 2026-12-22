// Q-06-এর client অংশের ছোট লেখার helper: server থেকে আসা template-এ মান বসানো আর ভাষার অঙ্ক।
// (next-intl-এর `t` client-এ পাঠানো যায় না, তাই লেখা raw template হিসেবে আসে: "{n}টি সেভ করুন")

export function fillText(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** ইংরেজি অঙ্ক → চালু ভাষার অঙ্ক (`digits` = "০১২৩৪৫৬৭৮৯" বা "0123456789") */
export function toDigits(value: number | string, digits: string): string {
  return String(value).replace(/\d/g, (digit) => digits[Number(digit)] ?? digit);
}
