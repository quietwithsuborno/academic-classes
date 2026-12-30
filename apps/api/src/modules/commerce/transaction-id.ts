/** Goes up when the rule below changes, because old rows keep the key of their own time. */
export const KEY_VERSION = 1;

/** The same ID gives the same key, however someone types it. */
export const transactionKey = (id: string) =>
  id
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - "০".charCodeAt(0)))
    .replace(/[\s-]/g, "")
    .toUpperCase();
