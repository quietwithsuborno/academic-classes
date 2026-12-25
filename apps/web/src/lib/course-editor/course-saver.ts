import { api } from "@/lib/api/client";
import { answerTime, ask, type Answered, type StaffErrorCode } from "@/lib/api/staff-call";
import type { OutlineValue, StaffCourse, StaffOutline, StoredImage } from "@/lib/api/staff-types";
import {
  courseParts,
  type CourseForm,
  type CoursePart,
  type CourseParts,
  newForm,
  partOfForm,
  partsOf,
  readForm,
} from "./course-form";
import { chaptersIn, lecturesIn, type OutlineForm, outlineFormOf, outlineValueOf, readOutline, withoutItem } from "./outline-form";
import { type AddedItems, adoptIds, mergeOutline } from "./outline-merge";
import { nextOutlineStep, type OutlineStep } from "./outline-steps";
import { same } from "./text";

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
  /** সিলেবাস, একইভাবে: শেষ যা জমা হয়েছে, আর ঘরে যা লেখা */
  outlineSaved: OutlineValue;
  outlineForm: OutlineForm;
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
export function viewOf({ course, outline, saved, form, outlineSaved, outlineForm }: EditorState) {
  const unfinished = course.status !== "draft";
  const { parts, problems, held: heldParts } = readForm(form, saved, { unfinished });
  const syllabus = readOutline(outlineForm, outlineSaved, { unfinished });
  const held = { ...heldParts, outline: syllabus.held };
  const dirty = {
    outline: !same(syllabus.value, outlineSaved),
    content: !same(parts.content, saved.content),
    listing: !same(parts.listing, saved.listing),
  };
  const { live } = partsOf(course);
  const wasOnSite = course.status === "published" || course.status === "archived";
  return {
    parts,
    /** সিলেবাস, পাঠানোর রূপে */
    syllabus: syllabus.value,
    problems,
    /** সিলেবাসের কয়টা ঘরের লেখা ঠিক করতে হবে */
    outlineProblems: syllabus.problems,
    live,
    dirty,
    held,
    /** কিছু এখনো জমা হয়নি */
    unsaved: Object.values(dirty).includes(true) || Object.values(held).includes(true),
    /** জমা আছে, কিন্তু সাইটে যায়নি */
    waiting:
      wasOnSite && (outline.hasDraft || !same(saved.content, live.content) || !same(saved.listing, live.listing)),
  };
}

export type OutlinePart = "subjects" | "chapters" | "lectures";
/** `hasOld`: জমা থাকা নতুন অধ্যায় সরাতে চাওয়া হয়েছে, কিন্তু ভেতরে সাইটে থাকা লেকচার আনা আছে */
export type ActionResult = "done" | "hasOld" | "unsaved" | "conflict" | "offline" | StaffErrorCode;

type Failed = Extract<Answered<unknown>, { ok: false }>;
/** `old`: এর মাঝে কেউ বদলেছেন, নতুনটা আনতে হবে। `stop`: এখন আর এগোনো যায় না, কারণ `sync`-এ। */
type StepResult = "saved" | "old" | "stop";
const unknownProblem: Failed = { ok: false, reached: true, code: null, error: null };
/** আবার পাঠালেও একই উত্তর আসবে */
const final: StaffErrorCode[] = ["VALIDATION", "FORBIDDEN", "NEEDS_ADMIN", "NOT_FOUND", "PAYLOAD_TOO_LARGE"];

type Backup = Pick<EditorState, "saved" | "form" | "outlineSaved" | "outlineForm">;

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
    const outlineSaved = outlineValueOf(outline);
    this.storageKey = `course-edit:${userId}:${course.id}`;
    this.state = {
      course,
      outline,
      saved: current,
      form: newForm(current),
      outlineSaved,
      outlineForm: outlineFormOf(outlineSaved),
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
      const backup = text ? (JSON.parse(text) as Partial<Backup>) : null;
      return backup?.outlineForm ? (backup as Backup) : null;
    } catch {
      return null;
    }
  }

  private writeBackup() {
    try {
      if (!viewOf(this.state).unsaved) return sessionStorage.removeItem(this.storageKey);
      const { saved, form, outlineSaved, outlineForm } = this.state;
      sessionStorage.setItem(this.storageKey, JSON.stringify({ saved, form, outlineSaved, outlineForm } satisfies Backup));
    } catch {
      // Browser জায়গা না দিলে শুধু এই বাড়তি কপিটা থাকে না; লেখা page-এ আছেই
    }
  }

  // ---------- লেখা ----------

  readonly edit = (change: (form: CourseForm) => Partial<CourseForm>) => {
    const { form } = this.state;
    this.edited({ form: { ...form, ...change(form) } });
  };

  readonly editOutline = (change: (form: OutlineForm) => OutlineForm) => {
    this.edited({ outlineForm: change(this.state.outlineForm) });
  };

  private edited(change: Pick<EditorState, "form"> | Pick<EditorState, "outlineForm">) {
    const { sync } = this.state;
    this.set({ ...change, sync: sync === "refused" ? "idle" : sync });
    this.writeBackup();
    if (sync !== "conflict") this.later(TYPING_PAUSE);
  }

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
    this.running ??= this.inTurn(async () => void (await this.saveAll())).finally(() => {
      this.running = undefined;
      this.set({ sending: false });
    });
    await this.running;
  };

  private async saveAll() {
    if (this.state.sync === "conflict") return;
    let conflicts = 0;
    let useless = 0;
    for (;;) {
      const { dirty, parts, syllabus } = viewOf(this.state);
      const part = courseParts.find((name) => dirty[name]);
      const { course, outline, outlineSaved } = this.state;
      const step = part ? null : nextOutlineStep(course, outline, outlineSaved, syllabus);
      if (!part && !step) {
        this.set({ sync: "idle" });
        return this.writeBackup();
      }
      this.set({ sending: true });
      const result = part ? await this.savePart(part, parts) : step ? await this.saveStep(step) : "stop";
      if (result === "stop") return;
      if (result === "saved") {
        // API "হয়েছে" বলেও কিছু না বদলালে একই request অনন্তকাল যেত
        useless = step && same(this.state.outlineSaved, outlineSaved) ? useless + 1 : 0;
        if (useless <= 3) continue;
        return this.stopped(unknownProblem);
      }
      // এর মাঝে বদলেছে। মিলে গেলে আবার পাঠানো; বারবার না মিললে থামা, পরে আবার চেষ্টা
      if (++conflicts > 3) return this.stopped(unknownProblem);
      if (!(await this.load())) return;
    }
  }

  private async savePart(part: CoursePart, parts: CourseParts): Promise<StepResult> {
    const answer = await this.send(part, parts);
    if (!answer.ok) return this.isOld(answer) ? "old" : this.stopped(answer);
    const { course, saved } = this.state;
    const { version, draftVersion } = answer.data;
    this.set({
      course: { ...course, version, drafts: { ...course.drafts, [`${part}Version`]: draftVersion } },
      saved: { ...saved, [part]: parts[part] },
    });
    this.writeBackup();
    return "saved";
  }

  private async saveStep({ send, after, added }: OutlineStep): Promise<StepResult> {
    const answer = await send();
    // NOT_FOUND: যে লেকচারে লেখা হচ্ছিল সেটা অন্যজন সরিয়েছেন
    if (!answer.ok) return this.isOld(answer) || answer.code === "NOT_FOUND" ? "old" : this.stopped(answer);
    const fresh = await this.fetchOutline();
    if (!fresh.ok) return this.stopped(fresh);
    return this.takeOutline(fresh.data, after, added) ? "saved" : "stop";
  }

  private isOld({ code }: Failed) {
    return code === "VERSION_CONFLICT" || code === "COURSE_STATE";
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

  private fetchOutline() {
    return ask(
      api.GET("/api/v1/staff/courses/{id}/outline", { params: { path: { id: this.state.course.id } }, signal: answerTime() }),
    );
  }

  /** আসা সিলেবাস বসানো। `base`: নিজের বদলগুলো কিসের উপর। false: দুজনের বদল এক জায়গায়, কিছুই বসেনি। */
  private takeOutline(outline: StaffOutline, base: OutlineValue, added?: AddedItems, take: "mine" | "theirs" = "mine"): boolean {
    const unfinished = this.state.course.status !== "draft";
    const fresh = outlineValueOf(outline);
    const read = (form: OutlineForm) => readOutline(form, base, { unfinished }).value;
    const form = adoptIds(this.state.outlineForm, read(this.state.outlineForm), base, fresh, added);
    const merged = mergeOutline(base, form, read(form), fresh, take);
    if (merged.conflict && take === "mine") {
      // নিজের পাঠানো অংশটুকু জমা হয়েছে, id-গুলোও জানা; বাকিটার সিদ্ধান্ত মানুষের
      this.set({ outlineForm: form, outlineSaved: base, sync: "conflict" });
      this.writeBackup();
      return false;
    }
    this.set({ outline, outlineSaved: fresh, outlineForm: merged.form });
    this.writeBackup();
    return true;
  }

  /** কেন জমা হলো না, আর পরে নিজে আবার চেষ্টা করা যায় কি না */
  private stopped({ reached, code }: Failed): "stop" {
    if (!reached) {
      this.set({ sync: "offline" });
      this.later(RETRY.offline);
    } else if (code === "UNAUTHENTICATED" || code === "SESSION_REVOKED") {
      this.set({ sync: "loggedOut" });
    } else if (code && final.includes(code)) {
      this.set({ sync: "refused" });
    } else {
      this.set({ sync: "failed" });
      this.later(RETRY.failed);
    }
    return "stop";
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
      this.fetchOutline(),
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
    // কোর্সের বাকি অংশ মিললে তবেই সিলেবাস; এটা না মিললে কিছুই বসে না
    if (!this.takeOutline(outline, this.state.outlineSaved, undefined, take)) return false;
    this.set({ course, saved: fresh, form: next, sync: "idle", images: { ...images, ...imagesOf(course) } });
    this.writeBackup();
    return true;
  }

  /** "নতুনটা খুলুন": যে ভাগে মেলেনি সেখানে অন্যজনের লেখা বসে, বাকি ভাগের নিজের লেখা থাকে */
  readonly openNewest = async () => {
    if (await this.refresh("theirs")) void this.save();
    return this.state.sync !== "conflict";
  };

  // ---------- সরানো ----------

  /**
   * বিষয়, অধ্যায় বা লেকচার, ভেতরের সবকিছুসহ। Database-এ গেছে এমন জিনিস API সরায়, আর সাথে সাথে। যা এখনো শুধু জমা থাকা
   * বদলে আছে (প্রকাশিত কোর্সে), সেটা তালিকা থেকে বাদ দিলেই হয়।
   */
  readonly remove = async (part: OutlinePart, key: string): Promise<ActionResult> => {
    let onlyHere = false;
    let hasOld = false;
    const result = await this.act(
      async (state) => {
        // জমা হওয়ার পরে id বদলে থাকতে পারে
        const itemId = idOfKey(state.outlineForm, part, key);
        if (itemId && isStored(state, itemId)) {
          const answer = await removeStored(state, part, itemId);
          // প্রকাশিত কোর্সে জমা থাকা নতুন বিষয় API চেনে না
          if (answer.ok || answer.code !== "NOT_FOUND" || state.course.status === "draft") return answer;
        }
        hasOld = part !== "lectures" && lecturesUnder(state.outlineForm, key).some(({ id }) => isStored(state, id));
        onlyHere = !hasOld;
        return done;
      },
      // সরানো জিনিসের আধা লেখাই হয়তো জমা হচ্ছে না
      { needsSaved: false },
    );
    if (hasOld) return "hasOld";
    if (result === "done" && onlyHere) this.editOutline((form) => withoutItem(form, key));
    return result;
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
          const { saved, outlineSaved } = this.state;
          this.set({ form: newForm(saved), outlineForm: outlineFormOf(outlineSaved), sync: "idle" });
          this.writeBackup();
        }
        return answer;
      },
      { needsSaved: false },
    );
}

const imagesOf = ({ image, drafts }: StaffCourse): Record<string, StoredImage> =>
  Object.fromEntries([image, drafts.image].flatMap((one) => (one ? [[one.id, one]] : [])));

const done: Answered<unknown> = { ok: true, data: undefined };

function idOfKey(form: OutlineForm, part: OutlinePart, key: string) {
  const items = { subjects: form.subjects, chapters: chaptersIn(form), lectures: lecturesIn(form) };
  return items[part].find((item) => item.key === key)?.id;
}
const lecturesUnder = (form: OutlineForm, key: string) =>
  form.subjects.flatMap((subject) => subject.chapters.filter((chapter) => subject.key === key || chapter.key === key).flatMap(({ lectures }) => lectures));

/** সরানোর route চেনে কি না। প্রকাশিত কোর্সে `version` ০ মানে শুধু জমা থাকা বদলে আছে। */
function isStored({ outline, course }: EditorState, id: string) {
  const chapters = outline.subjects.flatMap((subject) => subject.chapters);
  if (outline.subjects.some((subject) => subject.id === id)) return true;
  const item = [...chapters, ...chapters.flatMap(({ lectures }) => lectures)].find((one) => one.id === id);
  return item !== undefined && (course.status === "draft" || item.version > 0);
}

function removeStored({ course: { id }, outline: { version } }: EditorState, part: OutlinePart, itemId: string) {
  const options = { body: { version }, signal: answerTime() };
  if (part === "subjects") {
    const params = { path: { id, courseSubjectId: itemId } };
    return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/subjects/{courseSubjectId}/remove", { params, ...options }));
  }
  if (part === "chapters") {
    const params = { path: { id, chapterId: itemId } };
    return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/chapters/{chapterId}/remove", { params, ...options }));
  }
  const params = { path: { id, lectureId: itemId } };
  return ask<unknown>(api.POST("/api/v1/staff/courses/{id}/lectures/{lectureId}/remove", { params, ...options }));
}
