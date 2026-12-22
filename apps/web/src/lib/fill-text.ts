/** "{count}টি প্রশ্ন"-এর মতো লেখায় মান বসানো: server থেকে আসা লেখায় client-এ গোনা সংখ্যা (function props-এ যায় না) */
export function fillText(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
