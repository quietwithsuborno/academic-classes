import { api } from "@/lib/api/client";
import { answerTime, ask, type Answered, type StaffErrorCode } from "@/lib/api/staff-call";
import type { StaffCourse, StaffOutline, StoredImage } from "@/lib/api/staff-types";
import {
  courseParts,
  type CourseForm,
  type CoursePart,
  type CourseParts,
  newForm,
  partOfForm,
  partsOf,
  readForm,
  same,
} from "./course-form";

// G-23-এর লেখা নিজে জমা হওয়া (AS-B01, AS-B02)। নিয়ম একটাই: কোনো লেখা চুপচাপ হারায় না।
//
// - লেখা থামার ১ সেকেন্ড পরে যায়, একবারে একটাই request। উত্তরে আসা নতুন `version` নিয়ে পরেরটা।
// - API বলল মাঝে কেউ বদলেছেন (`VERSION_CONFLICT`): নতুনটা এনে ভাগ ধরে মেলানো হয়। একই ভাগে দুজনের বদল হলে তবেই
//   মানুষকে জিজ্ঞেস করা হয়। নিজের আগের request-এর উত্তর মাঝপথে হারালেও এই পথেই ধরা পড়ে, তখন কিছু জিজ্ঞেস করতে হয় না।
// - জমা করা, নতুনটা আনা আর প্রকাশের মতো কাজ সবসময় এক সারিতে (`inTurn`)। একসাথে চললে জমা হওয়ার আগের উত্তর পরে এসে
//   নতুন লেখার উপর বসতে পারত।
// - জমা না হওয়া পর্যন্ত লেখার কপি sessionStorage-এ: reload, back button বা login শেষ হলেও ফিরে আসে। শুধু এই tab-এ
//   থাকে, tab বন্ধ করলে মোছে; বন্ধ করার আগে browser নিজে জিজ্ঞেস করে।

const TYPING_PAUSE = 1000;
const RETRY = { offline: 5000, failed: 15_000 };

export type SyncState =
  | "idle"
  /** Internet নেই; নিজে আবার চেষ্টা করে */
  | "offline"
  /** API উত্তর দিয়েছে কিন্তু পারেনি; নিজে আবার চেষ্টা করে */
  | "failed"
  /** API লেখাটা নেয়নি; আবার পাঠালেও একই হবে */
  | "refused"
  | "loggedOut"
  | "conflict";

export type EditorState = {
  course: StaffCourse;
  outline: StaffOutline;
  /** শেষ যা জমা হয়েছে */
  saved: CourseParts;
  form: CourseForm;
  sync: SyncState;
  /** এই মুহূর্তে পাঠানো হচ্ছে। আটকে থাকা অবস্থায় আবার চেষ্টার সময় `sync` বদলায় না, নইলে বার্তাটা বারবার আসত-যেত। */
  sending: boolean;
  /** আগেরবার জমা না হওয়া লেখা ফিরে এসেছে */
  restored: boolean;
  /** প্রকাশ, আর্কাইভের মতো একটা কাজ চলছে */
  working: boolean;
  /** এই page-এ দেখা ছবিগুলো, id ধরে */
  images: Record<string, StoredImage>;
};

/** যা যা অবস্থা থেকে হিসাব করে পাওয়া যায় */
export function viewOf({ course, outline, saved, form }: EditorState) {
  const { parts, problems, held } = readForm(form, saved, { unfinished: course.status !== "draft" });
  const dirty = {
    content: !same(parts.content, saved.content),
    listing: !same(parts.listing, saved.listing),
  };
  const { live } = partsOf(course);
  const wasOnSite = course.status === "published" || course.status === "archived";
  return {
    parts,
    problems,
    live,
    dirty,
    held,
    /** কিছু এখনো জমা হয়নি */
    unsaved: dirty.content || dirty.listing || held.content || held.listing,
    /** জমা আছে, কিন্তু সাইটে যায়নি */
    waiting:
      wasOnSite && (outline.hasDraft || !same(saved.content, live.content) || !same(saved.listing, live.listing)),
  };
}

export type ActionResult = "done" | "unsaved" | "conflict" | "offline" | StaffErrorCode;

type Backup = Pick<EditorState, "saved" | "form">;

export class CourseSaver {
  private state: EditorState;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private last: Promise<unknown> = Promise.resolve();
  private started = false;
  private readonly storageKey: string;

  constructor(userId: string, course: StaffCourse, outline: StaffOutline) {
    const { current } = partsOf(course);
    this.storageKey = `course-edit:${userId}:${course.id}`;
    this.state = {
      course,
      outline,
      saved: current,
      form: newForm(current),
      sync: "idle",
      sending: false,
      restored: false,
      working: false,
      images: imagesOf(course),
    };
  }

  readonly getState = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private set(change: Partial<EditorState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const result = this.last.then(run);
    // একটা না হলেও পরেরগুলো চলে
    this.last = result.catch(() => undefined);
    return result;
  }

  // ---------- Page খোলা আর ছাড়া ----------

  /** Page দেখা গেলে। Next.js ছেড়ে যাওয়া page মনে রাখে, তাই একই page-এ আবারও চলতে পারে। */
  readonly start = () => {
    const onOnline = () => void this.save();
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (viewOf(this.state).unsaved) event.preventDefault();
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("beforeunload", onBeforeUnload);
    if (this.started) void this.refresh();
    else this.restore();
    this.started = true;
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeunload", onBeforeUnload);
      void this.save();
    };
  };

  private restore() {
    const backup = this.readBackup();
    if (!backup) return;
    const { course, outline } = this.state;
    this.set(backup);
    this.merge(course, outline);
    this.set({ restored: viewOf(this.state).unsaved });
    this.later(0);
  }

  private readBackup(): Backup | null {
    try {
      const text = sessionStorage.getItem(this.storageKey);
      return text ? (JSON.parse(text) as Backup) : null;
    } catch {
      return null;
    }
  }

  private writeBackup() {
    try {
      if (!viewOf(this.state).unsaved) return sessionStorage.removeItem(this.storageKey);
      const { saved, form } = this.state;
      sessionStorage.setItem(this.storageKey, JSON.stringify({ saved, form } satisfies Backup));
    } catch {
      // Browser জায়গা না দিলে শুধু এই বাড়তি কপিটা থাকে না; লেখা page-এ আছেই
    }
  }

  // ---------- লেখা ----------

  readonly edit = (change: (form: CourseForm) => Partial<CourseForm>) => {
    const { form, sync } = this.state;
    this.set({ form: { ...form, ...change(form) }, sync: sync === "refused" ? "idle" : sync });
    this.writeBackup();
    if (sync !== "conflict") this.later(TYPING_PAUSE);
  };

  /** নতুন তোলা ছবি বসানো; লেখার মতো অপেক্ষা করে না */
  readonly setImage = (image: StoredImage) => {
    this.set({ images: { ...this.state.images, [image.id]: image } });
    this.edit(() => ({ imageFileId: image.id }));
    void this.save();
  };

  readonly hideRestored = () => this.set({ restored: false });

  private later(delay: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), delay);
  }

  /** এখনই জমা করা। একটা চললে সেটার শেষ পর্যন্ত অপেক্ষা; তার মাঝে লেখা কিছু থাকলে সেটাও যায়। */
  readonly save = async () => {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.running ??= this.inTurn(() => this.saveAll()).finally(() => {
      this.running = undefined;
      this.set({ sending: false });
    });
    await this.running;
  };

  private async saveAll() {
    if (this.state.sync === "conflict") return;
    let conflicts = 0;
    for (;;) {
      const { dirty, parts } = viewOf(this.state);
      const part = courseParts.find((name) => dirty[name]);
      if (!part) {
        this.set({ sync: "idle" });
        return this.writeBackup();
      }
      this.set({ sending: true });
      const answer = await this.send(part, parts);
      if (answer.ok) {
        const { course, saved } = this.state;
        const { version, draftVersion } = answer.data;
        this.set({
          course: { ...course, version, drafts: { ...course.drafts, [`${part}Version`]: draftVersion } },
          saved: { ...saved, [part]: parts[part] },
        });
        this.writeBackup();
        continue;
      }
      if (answer.code === "VERSION_CONFLICT" || answer.code === "COURSE_STATE") {
        // মিলে গেলে আবার পাঠানো; বারবার না মিললে থামা, পরে আবার চেষ্টা
        if (++conflicts > 3) return this.stopped({ ...answer, code: null });
        if (await this.load()) continue;
        return;
      }
      return this.stopped(answer);
    }
  }

  private send(part: CoursePart, parts: CourseParts) {
    const { id, version, drafts } = this.state.course;
    const options = { params: { path: { id } }, signal: answerTime() };
    return part === "content"
      ? ask(
          api.PUT("/api/v1/staff/courses/{id}/content", {
            ...options,
            body: { ...parts.content, version, draftVersion: drafts.contentVersion },
          }),
        )
      : ask(
          api.PUT("/api/v1/staff/courses/{id}/listing", {
            ...options,
            body: { ...parts.listing, version, draftVersion: drafts.listingVersion },
          }),
        );
  }

  /** কেন জমা হলো না, আর পরে নিজে আবার চেষ্টা করা যায় কি না */
  private stopped({ reached, code }: Extract<Answered<unknown>, { ok: false }>) {
    if (!reached) {
      this.set({ sync: "offline" });
      return this.later(RETRY.offline);
    }
    if (code === "UNAUTHENTICATED" || code === "SESSION_REVOKED") return this.set({ sync: "loggedOut" });
    if (code === "VALIDATION" || code === "FORBIDDEN" || code === "NOT_FOUND" || code === "PAYLOAD_TOO_LARGE") {
      return this.set({ sync: "refused" });
    }
    this.set({ sync: "failed" });
    this.later(RETRY.failed);
  }

  // ---------- অন্য কেউ বদলালে ----------

  private refresh(take?: "mine" | "theirs") {
    return this.inTurn(() => this.load(take));
  }

  /** API থেকে নতুনটা এনে মেলানো। false: আনা যায়নি, বা দুজনের বদল এক জায়গায়। শুধু নিজের পালায় ডাকা (`inTurn`)। */
  private async load(take: "mine" | "theirs" = "mine"): Promise<boolean> {
    const params = { params: { path: { id: this.state.course.id } }, signal: answerTime() };
    const [course, outline] = await Promise.all([
      ask(api.GET("/api/v1/staff/courses/{id}", params)),
      ask(api.GET("/api/v1/staff/courses/{id}/outline", params)),
    ]);
    if (!course.ok || !outline.ok) {
      const failed = course.ok ? outline : course;
      if (!failed.ok && this.state.sync !== "conflict") this.stopped(failed);
      return false;
    }
    return this.merge(course.data, outline.data, take);
  }

  private merge(course: StaffCourse, outline: StaffOutline, take: "mine" | "theirs" = "mine"): boolean {
    const { saved, form, images } = this.state;
    const { parts, dirty, held, unsaved } = viewOf(this.state);
    const fresh = partsOf(course).current;
    let next = form;
    // বাতিল কোর্সে কিছুই জমা করা যায় না
    let conflict = course.status === "discarded" && unsaved;
    for (const part of courseParts) {
      const theirsChanged = !same(fresh[part], saved[part]);
      const mineChanged = dirty[part] || held[part];
      if (take === "theirs" ? theirsChanged || conflict : theirsChanged && !mineChanged) {
        next = { ...next, ...partOfForm(part, fresh) };
      } else if (theirsChanged && !same(fresh[part], parts[part])) {
        conflict = true;
      }
    }
    if (conflict && take === "mine") {
      this.set({ sync: "conflict" });
      return false;
    }
    this.set({ course, outline, saved: fresh, form: next, sync: "idle", images: { ...images, ...imagesOf(course) } });
    this.writeBackup();
    return true;
  }

  /** "নতুনটা খুলুন": যে ভাগে মেলেনি সেখানে অন্যজনের লেখা বসে, বাকি ভাগের নিজের লেখা থাকে */
  readonly openNewest = async () => {
    if (await this.refresh("theirs")) void this.save();
    return this.state.sync !== "conflict";
  };

  // ---------- প্রকাশ, "সাইটে দিন" আর বাকি কাজ ----------

  /** আগে সব লেখা জমা, তারপর কাজটা, তারপর নতুন অবস্থা আনা। */
  readonly act = async (
    run: (state: EditorState) => Promise<Answered<unknown>>,
    { needsSaved = true }: { needsSaved?: boolean } = {},
  ): Promise<ActionResult> => {
    this.set({ working: true });
    try {
      await this.save();
      return await this.inTurn(async () => {
        if (this.state.sync === "conflict") return "conflict";
        if (needsSaved && viewOf(this.state).unsaved) return this.state.sync === "offline" ? "offline" : "unsaved";
        const answer = await run(this.state);
        if (!answer.ok && !answer.reached) return "offline";
        // না হলেও আনা হয়: page হয়তো পুরোনো অবস্থা দেখাচ্ছে
        await this.load();
        return answer.ok ? "done" : (answer.code ?? "INTERNAL");
      });
    } finally {
      this.set({ working: false });
    }
  };

  /** "বদল বাদ দিন": জমা থাকা আর এখনো জমা না হওয়া, দুটোই যায়। না পারলে সব আগের মতো থাকে। */
  readonly dropChanges = (run: (state: EditorState) => Promise<Answered<unknown>>): Promise<ActionResult> =>
    this.act(
      async (state) => {
        const answer = await run(state);
        if (answer.ok) {
          // এর পরে নতুনটা আনা হয়; নিজের কোনো বদল আর নেই বলে সেটাই পুরো বসে
          this.set({ form: newForm(this.state.saved), sync: "idle" });
          this.writeBackup();
        }
        return answer;
      },
      { needsSaved: false },
    );
}

const imagesOf = ({ image, drafts }: StaffCourse): Record<string, StoredImage> =>
  Object.fromEntries([image, drafts.image].flatMap((one) => (one ? [[one.id, one]] : [])));
