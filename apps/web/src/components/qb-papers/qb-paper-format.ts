// Q-07-এর client component-এ সংখ্যা আর সময় লেখা: server-এ বানানো অঙ্ক (`digits`, "০১২…৯") আর
// লেখার ছাঁচ (`{n}`) দিয়ে, যাতে client-এ next-intl-এর পুরো messages না লাগে।

export const fillText = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

/** 12.5 → "১২.৫" */
export const toDigits = (value: number | string, digits: string) => String(value).replace(/\d/g, (digit) => digits[Number(digit)] ?? digit);

export type QbDurationLabels = { hoursMinutes: string; hours: string; minutes: string };

/** 155 → "২ ঘণ্টা ৩৫ মিনিট" */
export function formatQbDuration(total: number, labels: QbDurationLabels, digits: string): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return fillText(labels.minutes, { m: toDigits(minutes, digits) });
  if (minutes === 0) return fillText(labels.hours, { h: toDigits(hours, digits) });
  return fillText(labels.hoursMinutes, { h: toDigits(hours, digits), m: toDigits(minutes, digits) });
}
