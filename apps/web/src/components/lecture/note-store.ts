// "আমার নোট" (D-240): লেকচারে student-এর নিজের নোট, ভিডিওর মুহূর্তসহ। Mock-এ এই device-এর localStorage-এ (cookie-র ৪KB-তে
// লেখা ধরে না); Backend এলে `GET/POST/DELETE /me/lectures/:id/notes`, তখন সব device-এ একই।
// `useSyncExternalStore`-এর জন্য: snapshot একই array যতক্ষণ না বদলায়; server-এ সবসময় ফাঁকা।

export type LectureNote = { id: string; seconds: number; text: string };

const EMPTY: LectureNote[] = [];
const cache = new Map<string, LectureNote[]>();
const listeners = new Set<() => void>();
const storageKey = (lectureId: string) => `lecture-notes:${lectureId}`;

function isNote(value: unknown): value is LectureNote {
  const note = value as Partial<LectureNote> | null;
  return typeof note?.id === "string" && typeof note.text === "string" && Number.isFinite(note.seconds);
}

export function getNotes(lectureId: string): LectureNote[] {
  const key = storageKey(lectureId);
  const cached = cache.get(key);
  if (cached) return cached;
  let notes = EMPTY;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(parsed)) notes = parsed.filter(isNote);
  } catch {
    // ভাঙা লেখা থাকলে ফাঁকা থেকে শুরু
  }
  cache.set(key, notes);
  return notes;
}

export const getServerNotes = () => EMPTY;

export function subscribeNotes(listener: () => void) {
  listeners.add(listener);
  // অন্য tab-এ বদলালে
  const onStorage = (event: StorageEvent) => {
    if (event.key === null) cache.clear();
    else if (!cache.delete(event.key)) return;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** @returns device-এ রাখা গেছে কি না (জায়গা নেই বা private mode হলে false, তখন শুধু এই tab-এ) */
function save(lectureId: string, notes: LectureNote[]): boolean {
  const key = storageKey(lectureId);
  cache.set(key, notes);
  let stored = true;
  try {
    localStorage.setItem(key, JSON.stringify(notes));
  } catch {
    stored = false;
  }
  for (const listener of listeners) listener();
  return stored;
}

/** ভিডিওর ক্রমে বসায়; মুছে ফেলা নোট ফিরিয়ে আনতেও এটাই */
export function addNote(lectureId: string, note: LectureNote): boolean {
  return save(lectureId, [...getNotes(lectureId), note].sort((a, b) => a.seconds - b.seconds));
}

export function removeNote(lectureId: string, noteId: string) {
  save(
    lectureId,
    getNotes(lectureId).filter((note) => note.id !== noteId)
  );
}
