// Q-02-এর বাছাই (Q2-3): সারির checkbox আর উপরের বার দুটো আলাদা জায়গায়, তাই বাইরের store (`useSyncExternalStore`)।
// পাতা বা filter বদলালেও বাছাই থাকে (একাধিক পাতা থেকে প্রশ্ন বেছে প্রশ্নপত্র বানানো যায়); "বাছাই তুলুন" বা কাজ শেষে খালি।

export type QbPicked = {
  /** টপিক বদল একই বিষয়ের ভেতরেই হয় */
  subjectId: string;
  /** এই মানুষ প্রশ্নটা বদলাতে পারেন কি না (D-245) */
  editable: boolean;
  /** মুছতে পারেন কি না */
  deletable: boolean;
  /** কয়টা পরীক্ষায় ব্যবহার হয়েছে (মোছার dialog-এর লেখা) */
  used: number;
};

let picked: ReadonlyMap<string, QbPicked> = new Map();
const EMPTY: ReadonlyMap<string, QbPicked> = picked;
const listeners = new Set<() => void>();

function set(next: Map<string, QbPicked>) {
  picked = next;
  listeners.forEach((listener) => listener());
}

export function subscribeQbPicked(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getQbPicked = () => picked;
export const getServerQbPicked = () => EMPTY;

export function toggleQbPicked(id: string, info: QbPicked, on: boolean) {
  const next = new Map(picked);
  if (on) next.set(id, info);
  else next.delete(id);
  set(next);
}

/** এই পাতার সব একসাথে বাছা বা তোলা */
export function setQbPickedMany(items: ({ id: string } & QbPicked)[], on: boolean) {
  const next = new Map(picked);
  for (const { id, ...info } of items) {
    if (on) next.set(id, info);
    else next.delete(id);
  }
  set(next);
}

export function clearQbPicked() {
  if (picked.size > 0) set(new Map());
}

/** মোছা প্রশ্নগুলো বাছাই থেকে বাদ */
export function dropQbPicked(ids: string[]) {
  if (!ids.some((id) => picked.has(id))) return;
  const next = new Map(picked);
  for (const id of ids) next.delete(id);
  set(next);
}
