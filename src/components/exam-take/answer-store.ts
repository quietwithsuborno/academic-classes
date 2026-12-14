// পরীক্ষার উত্তর device-এ (XM-B08): প্রতিটি বাছাই সাথে সাথে localStorage-এ, তাই page বন্ধ/reload/internet গেলেও থাকে।
// একই পরীক্ষা অন্য tab-এ খোলা থাকলে `storage` event-এ সেখানেও বদলায় (XM-B09)। CQ খাতার পাতার তালিকাও এখানে (ছবি না)।
// React-এর `useSyncExternalStore`-এর জন্য: snapshot একই object যতক্ষণ না বদলায়; server-এ সবসময় ফাঁকা।

export type AttemptAnswers = {
  /** প্রশ্নের id → বাছাই করা option-এর index */
  answers: Record<string, number>;
  /** "পরে দেখব" চিহ্ন দেওয়া প্রশ্নের id */
  flagged: string[];
  /** CQ খাতার পাতা, ক্রমে (XM-B06) */
  pages: ScriptPage[];
};

/** খাতার একটা পাতা: ছবি বা PDF; `failed` = upload হয়নি ("আবার চেষ্টা করো") */
export type ScriptPage = { id: string; name: string; kind: "image" | "pdf"; status: "uploaded" | "failed" };

const EMPTY: AttemptAnswers = { answers: {}, flagged: [], pages: [] };
const cache = new Map<string, AttemptAnswers>();
const listeners = new Set<() => void>();

function isScriptPage(value: unknown): value is ScriptPage {
  const page = value as Partial<ScriptPage> | null;
  return (
    typeof page?.id === "string" &&
    typeof page.name === "string" &&
    (page.kind === "image" || page.kind === "pdf") &&
    (page.status === "uploaded" || page.status === "failed")
  );
}

function isAttemptAnswers(value: unknown): value is Omit<AttemptAnswers, "pages"> & { pages?: unknown } {
  if (typeof value !== "object" || value === null) return false;
  const { answers, flagged } = value as AttemptAnswers;
  return (
    typeof answers === "object" &&
    answers !== null &&
    Object.values(answers).every((option) => Number.isInteger(option)) &&
    Array.isArray(flagged) &&
    flagged.every((id) => typeof id === "string")
  );
}

function read(key: string): AttemptAnswers {
  const cached = cache.get(key);
  if (cached) return cached;
  let value = EMPTY;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (isAttemptAnswers(parsed)) {
      const pages = Array.isArray(parsed.pages) ? parsed.pages.filter(isScriptPage) : [];
      value = { answers: parsed.answers, flagged: parsed.flagged, pages };
    }
  } catch {
    // ভাঙা লেখা থাকলে ফাঁকা থেকে শুরু
  }
  cache.set(key, value);
  return value;
}

export function subscribeAnswers(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || cache.has(event.key)) {
      if (event.key === null) cache.clear();
      else cache.delete(event.key);
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getAnswers(key: string): AttemptAnswers {
  return read(key);
}

export function getServerAnswers(): AttemptAnswers {
  return EMPTY;
}

export function updateAnswers(key: string, change: (current: AttemptAnswers) => AttemptAnswers) {
  const next = change(read(key));
  cache.set(key, next);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // জায়গা নেই বা private mode: এই tab-এ তবু থাকে
  }
  for (const listener of listeners) listener();
}
