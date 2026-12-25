import type { Answered } from "@/lib/api/staff-call";
import type { SyncState } from "@/lib/course-editor/course-saver";
import { same } from "@/lib/course-editor/text";

// ছোট form-এর নিজে নিজে জমা: এক খসড়া, এক request (G-08 শ্রেণি; পরে মেন্টর আর সাইটের লেখাও)। কোর্সের মতো ভাগে ভাগে জমা
// বা দুজনের বদল মেলানো নেই: অন্য কেউ বদলালে মানুষকে জিজ্ঞেস করা হয়।

export type Snapshot<Form> = {
  version: number;
  draftVersion: number;
  form: Form;
  /** জমা আছে, সাইটে যায়নি */
  waiting: boolean;
  /** এখন সাইটে দেখা যায় কি না, form-এ যা-ই থাকুক (শুধু মেন্টরে) */
  onSite?: boolean;
};
export type DraftState<Form, Value> = Snapshot<Form> & { saved: Value; sync: SyncState; sending: boolean };
type Rules<Form, Value> = {
  /** `held`: কোনো ঘরের লেখা API নেবে না, তাই পাঠানো হয় না */
  read: (form: Form) => { value: Value; held: boolean };
  save: (draftVersion: number, value: Value) => Promise<Answered<Snapshot<Form>>>;
  load: () => Promise<Answered<Snapshot<Form>>>;
};
export type DraftResult = "done" | "unsaved" | "offline" | "conflict" | "failed" | "loggedOut" | "inUse";

const TYPING_PAUSE = 1000;
const RETRY = { offline: 5000, failed: 15_000 };

export class DraftSaver<Form, Value> {
  private state: DraftState<Form, Value>;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** একসাথে দুটো request গেলে দ্বিতীয়টার version পুরোনো হতো */
  private turn: Promise<unknown> = Promise.resolve();

  constructor(
    first: Snapshot<Form>,
    private readonly rules: Rules<Form, Value>,
  ) {
    this.state = { ...first, saved: rules.read(first.form).value, sync: "idle", sending: false };
  }

  readonly getState = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  readonly edit = (change: Partial<Form>) => {
    const { sync } = this.state;
    this.set({ form: { ...this.state.form, ...change }, sync: sync === "refused" ? "idle" : sync });
    if (sync !== "conflict") this.later(TYPING_PAUSE);
  };

  readonly isUnsaved = () => {
    const { value, held } = this.rules.read(this.state.form);
    return held || !same(value, this.state.saved);
  };

  /** Page খোলা থাকা পর্যন্ত। ছাড়ার সময় বাকি লেখা সাথে সাথে পাঠানো। */
  readonly start = () => {
    const onOnline = () => void this.save();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!this.isUnsaved()) return;
      void this.save();
      event.preventDefault();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      void this.save();
    };
  };

  readonly save = () => this.inTurn(() => this.saveNow());

  /** আগে লেখা জমা, তারপর কাজটা (সাইটে দেওয়া, বদল বাদ দেওয়া) */
  readonly act = (
    send: (state: DraftState<Form, Value>) => Promise<Answered<Snapshot<Form>>>,
    { needsSaved = true } = {},
  ): Promise<DraftResult> =>
    this.inTurn(async () => {
      if (needsSaved) {
        await this.saveNow();
        if (this.state.sync === "conflict") return "conflict";
        if (this.isUnsaved()) return "unsaved";
      } else clearTimeout(this.timer);
      const before = this.state.form;
      this.set({ sending: true });
      const answer = await send(this.state);
      this.set({ sending: false });
      if (answer.ok) {
        this.accept(answer.data, before);
        return "done";
      }
      if (!answer.reached) return "offline";
      if (answer.code === "VERSION_CONFLICT") {
        this.set({ sync: "conflict" });
        return "conflict";
      }
      if (answer.code === "IN_USE") return "inUse";
      return answer.code === "UNAUTHENTICATED" || answer.code === "SESSION_REVOKED" ? "loggedOut" : "failed";
    });

  /** নিজের না-জমা লেখা ছেড়ে নতুনটা */
  readonly openNewest = () =>
    this.inTurn(async () => {
      const answer = await this.rules.load();
      if (answer.ok) this.accept(answer.data, this.state.form);
      return answer.ok;
    });

  /** `before`-এর পরে লেখা কিছু থাকলে form-এ সেটাই থাকে, আর পরে জমা হয় */
  private accept(fresh: Snapshot<Form>, before: Form) {
    const { form } = this.state;
    const isWriting = form !== before;
    this.set({ ...fresh, form: isWriting ? form : fresh.form, saved: this.rules.read(fresh.form).value, sync: "idle" });
    if (isWriting) this.later(TYPING_PAUSE);
  }

  private async saveNow(): Promise<void> {
    clearTimeout(this.timer);
    while (this.state.sync !== "conflict") {
      const { value, held } = this.rules.read(this.state.form);
      if (held || same(value, this.state.saved)) return this.set({ sync: "idle" });
      this.set({ sending: true });
      const answer = await this.rules.save(this.state.draftVersion, value);
      this.set({ sending: false });
      if (!answer.ok) return this.stopped(answer);
      const { version, draftVersion, waiting } = answer.data;
      this.set({ version, draftVersion, waiting, saved: value });
    }
  }

  private stopped({ reached, code }: Extract<Answered<unknown>, { ok: false }>) {
    if (!reached) {
      this.set({ sync: "offline" });
      this.later(RETRY.offline);
    } else if (code === "VERSION_CONFLICT") this.set({ sync: "conflict" });
    else if (code === "UNAUTHENTICATED" || code === "SESSION_REVOKED") this.set({ sync: "loggedOut" });
    else if (code === "VALIDATION" || code === "FORBIDDEN" || code === "NOT_FOUND") this.set({ sync: "refused" });
    else {
      this.set({ sync: "failed" });
      this.later(RETRY.failed);
    }
  }

  private later(time: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), time);
  }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const next = this.turn.then(run);
    this.turn = next.catch(() => undefined);
    return next;
  }

  private set(change: Partial<DraftState<Form, Value>>) {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
