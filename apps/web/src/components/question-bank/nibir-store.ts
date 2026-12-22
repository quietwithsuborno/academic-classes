// নিবিড়ের অবস্থা (spec ২.৪, QB-6): কোথায় ভাসছে, ঘর বাছার মোড, কোন ঘরে বসানো (১, ২…), কথাবার্তা।
// সব প্রশ্নব্যাংক page-এ একটাই নিবিড়, তাই বাইরের store (`useSyncExternalStore`)। ভাসার জায়গা এই device-এর
// localStorage-এ ("জায়গাটা মনে থাকে"); বসানো আর কথাবার্তা শুধু এই tab-এ (backend এলে কাজগুলো server-এ, যিনি বলেছেন তাঁর নামে)।

/** `attachment`: সাথে দেওয়া ছবির নাম (Q3-6, ঘরের কথার box-এ পেস্ট বা বাছা) */
export type NibirMessage = { id: number; from: "me" | "nibir"; text: string; attachment?: string };
/** নিবিড়ের প্রস্তাবিত বদল, ঘরের ভেতরেই দেখায় (পুরোনো কাটা, নতুনটা চিহ্নিত); রাখলে বা ফেরালে null */
export type NibirProposal = { old: string; next: string };
export type NibirPin = {
  n: number;
  targetId: string;
  label: string;
  messages: NibirMessage[];
  thinking: boolean;
  /** ঘর নিজেই কথার box দেখায় (Q-03 হাতে লিখুন); ভাসমান panel খোলে না */
  inline: boolean;
  proposal: NibirProposal | null;
};
export type NibirState = {
  /** ঘর বাছার মোড: সব ঘরের উপরে "এখানে বসান" button */
  picking: boolean;
  pins: NibirPin[];
  /** কথা বলার box কোন ঘরের জন্য খোলা */
  activeTargetId: string | null;
};
/**
 * ভাসার জায়গা: কাছের পাশের কিনারা (বাঁ বা ডান) আর নিচ থেকে কত px। কাছের কিনারা ধরে রাখায় জানালা ছোট-বড় হলেও
 * নিবিড় সেই কোণের সাথে থাকে; তবু বড় screen-এ রাখা মাপ ছোট screen-এ বেশি হতে পারে, তাই দেখানোর সময় CSS clamp।
 */
export type NibirPosition = { edge: "left" | "right"; x: number; bottom: number };

let state: NibirState = { picking: false, pins: [], activeTargetId: null };
const SERVER_STATE = state;
const listeners = new Set<() => void>();
let nextMessageId = 1;

function set(next: NibirState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function subscribeNibir(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getNibir = () => state;
export const getServerNibir = () => SERVER_STATE;

export function startPicking() {
  set({ ...state, picking: true, activeTargetId: null });
}
export function stopPicking() {
  if (state.picking) set({ ...state, picking: false });
}

/**
 * ঘরে বসানো; আগে থেকে বসানো থাকলে সেই কথাবার্তাই খোলে। `say` দিলে সাথে সাথে পাঠায় (প্রস্তাব-chip)।
 * `inline`: ঘর নিজের ভেতরেই কথার box দেখায় (Q3-6)।
 */
export function placeNibir(
  targetId: string,
  label: string,
  say?: { text: string; reply: string; proposal?: NibirProposal },
  inline = false
) {
  const existing = state.pins.find((pin) => pin.targetId === targetId);
  const pins = existing
    ? state.pins
    : [...state.pins, { n: state.pins.length + 1, targetId, label, messages: [], thinking: false, inline, proposal: null }];
  set({ picking: false, pins, activeTargetId: targetId });
  if (say) sendToNibir(targetId, say.text, say.reply, { proposal: say.proposal });
}

export function openNibir(targetId: string) {
  set({ ...state, picking: false, activeTargetId: targetId });
}
export function closeNibir() {
  set({ ...state, activeTargetId: null });
}

function updatePin(targetId: string, change: (pin: NibirPin) => NibirPin) {
  set({ ...state, pins: state.pins.map((pin) => (pin.targetId === targetId ? change(pin) : pin)) });
}

/**
 * Mock: একটু পরে নিবিড়ের উত্তর (backend এলে AI-এর আসল উত্তর)। `proposal` দিলে উত্তরের সাথে ঘরে বদলটা দেখায়
 * (Q3-6: ঘর সেটা আগে-পরে দেখায়, "রাখুন (Tab)" / "আগেরটা (Esc)")।
 */
export function sendToNibir(targetId: string, text: string, reply: string, extra?: { attachment?: string; proposal?: NibirProposal }) {
  const message = text.trim();
  if (!message && !extra?.attachment) return;
  updatePin(targetId, (pin) => ({
    ...pin,
    thinking: true,
    proposal: null,
    messages: [...pin.messages, { id: nextMessageId++, from: "me", text: message, attachment: extra?.attachment }],
  }));
  setTimeout(() => {
    updatePin(targetId, (pin) => ({
      ...pin,
      thinking: false,
      proposal: extra?.proposal ?? null,
      messages: [...pin.messages, { id: nextMessageId++, from: "nibir", text: reply }],
    }));
  }, 1200);
}

/** নিবিড়ের বদল রাখা বা ফেরানো হলো: ঘর আবার সাধারণ লেখার ঘর */
export function settleNibirProposal(targetId: string) {
  updatePin(targetId, (pin) => ({ ...pin, proposal: null }));
}

// ---------- ভাসার জায়গা ----------
const POSITION_KEY = "qb-nibir-position";
let position: NibirPosition | null | undefined;
const positionListeners = new Set<() => void>();

export function getNibirPosition(): NibirPosition | null {
  if (position !== undefined) return position;
  position = null;
  try {
    const parsed = JSON.parse(localStorage.getItem(POSITION_KEY) ?? "null") as Partial<NibirPosition> | null;
    if ((parsed?.edge === "left" || parsed?.edge === "right") && Number.isFinite(parsed.x) && Number.isFinite(parsed.bottom)) {
      position = parsed as NibirPosition;
    }
  } catch {
    // ভাঙা লেখা থাকলে শুরুর জায়গা
  }
  return position;
}
export const getServerNibirPosition = () => null;

export function subscribeNibirPosition(listener: () => void) {
  positionListeners.add(listener);
  return () => positionListeners.delete(listener);
}

export function saveNibirPosition(next: NibirPosition) {
  position = next;
  try {
    localStorage.setItem(POSITION_KEY, JSON.stringify(next));
  } catch {
    // জায়গা না থাকলে শুধু এই tab-এ মনে থাকে
  }
  positionListeners.forEach((listener) => listener());
}
