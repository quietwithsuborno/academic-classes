import type messages from "../../messages/bn.json";
import type { History } from "./api/staff-types";
import type { LocalizedText } from "./types";

// G-30: API-র ইতিহাসের একটা entry থেকে একটা বাক্য। এখানে শুধু কোন বাক্য আর তার ভেতরের মান; লেখা `MemberAdmin.log.say`-এ।

export type HistoryEntry = Pick<History["entries"][number], "action" | "actor" | "targetType" | "targetId" | "details">;
type Log = (typeof messages)["MemberAdmin"]["log"];
export type SentenceKey = keyof Log["say"];
export type HistoryField = keyof Log["fields"];
export type Sentence = { key: SentenceKey; values: Record<string, string | number> };

/** যে শব্দগুলো ভাষা বা নামের তালিকা দেখে বসে */
export type HistoryWords = {
  /** id-র এখনকার নাম; না থাকলে "(নাম নেই)" */
  name: (id: unknown) => string;
  text: (value: LocalizedText | null) => string;
  role: (role: string) => string;
  permission: (permission: string) => string;
  price: (taka: number | null) => string;
  provider: (provider: string) => string;
  fields: (fields: HistoryField[]) => string;
};

const courseFields = [
  "title",
  "slug",
  "description",
  "imageFileId",
  "overviewVideo",
  "features",
  "faqs",
  "mentorIds",
  "priceTaka",
  "display",
  "syllabus",
] as const satisfies HistoryField[];

const asString = (value: unknown) => (typeof value === "string" ? value : "");
const asNumber = (value: unknown) => (typeof value === "number" ? value : null);
const asObject = (value: unknown) => (value !== null && typeof value === "object" ? (value as Record<string, unknown>) : null);
const asText = (value: unknown) => (typeof asObject(value)?.bn === "string" ? (value as LocalizedText) : null);

/** চেনা না গেলে "other", যাতে API নতুন কিছু লিখলেও page ভাঙে না */
export function describeEntry({ action, actor, targetType, targetId, details }: HistoryEntry, words: HistoryWords): Sentence {
  const say = (key: SentenceKey, values: Sentence["values"] = {}): Sentence => ({ key, values });
  const { from, to } = details;
  const target = words.name(targetId);
  const isOwn = actor?.id === targetId;
  const fieldsIn = (known: readonly HistoryField[]) => {
    const changed = Array.isArray(details.fields) ? details.fields : [];
    return known.filter((field) => changed.includes(field));
  };

  switch (action) {
    case "staff.invited":
      return say("invited", { email: asString(details.email), role: words.role(asString(details.role)) });
    case "staff.invitationCancelled":
      return say("invitationCancelled", { email: asString(details.email), role: words.role(asString(details.role)) });
    case "staff.invitationAccepted":
      return say("invitationAccepted", { name: target, role: words.role(asString(to)) });
    case "user.roleChanged":
      if (!to) return say("roleRemoved", { name: target });
      if (!from) return say("roleGiven", { name: target, role: words.role(asString(to)) });
      return say("roleChanged", { name: target, from: words.role(asString(from)), to: words.role(asString(to)) });
    case "user.permissionChanged":
      return say(to ? "permissionOn" : "permissionOff", { name: target, permission: words.permission(asString(details.permission)) });
    case "user.contactChanged": {
      const what = words.fields(fieldsIn(["phone", "address"]));
      return isOwn ? say("ownContactChanged", { what }) : say("contactChanged", { name: target, what });
    }
    case "user.suspended":
      return say("suspended", { name: target });
    case "user.unsuspended":
      return say("unsuspended", { name: target });
    case "user.deviceChangesGranted":
      return say("deviceChangesGranted", { name: target, count: (asNumber(to) ?? 0) - (asNumber(from) ?? 0) });
    case "device.replaced":
      return say("deviceReplaced", { name: target });

    case "course.created":
      return say("courseCreated", { course: target });
    case "course.copied":
      return say("courseCopied", { course: target, from: words.name(from) });
    case "course.contentChanged":
    case "course.listingChanged": {
      const fields = fieldsIn(courseFields);
      return fields.length > 0 ? say("courseChanged", { course: target, what: words.fields(fields) }) : say("courseTextChanged", { course: target });
    }
    case "course.applied": {
      const fields = fieldsIn(courseFields);
      return fields.length > 0 ? say("courseApplied", { course: target, what: words.fields(fields) }) : say("courseAppliedAll", { course: target });
    }
    case "course.priceChanged": {
      const [before, after] = [asNumber(from), asNumber(to)];
      if (after === null) return say("priceRemoved", { course: target });
      if (before === null) return say("priceSet", { course: target, to: words.price(after) });
      return say("priceChanged", { course: target, from: words.price(before), to: words.price(after) });
    }
    case "course.published":
      return say("coursePublished", { course: target });
    case "course.archived":
      return say("courseArchived", { course: target });
    case "course.discarded":
      return say("courseDiscarded", { course: target });
    case "course.restored":
      return say("courseRestored", { course: target });
    case "course.classChanged":
      return say("courseClassChanged", { course: target, from: words.name(from), to: words.name(to) });
    case "course.teacherAssigned":
      return say("teacherAssigned", { course: target, name: words.name(details.userId) });
    case "course.teacherRemoved":
      return say("teacherRemoved", { course: target, name: words.name(details.userId) });

    case "syllabus.changed": {
      const count = asNumber(details.count) ?? 1;
      if (details.added === "subject") return say("subjectAdded", { course: target });
      if (details.added === "chapters") return say("chaptersAdded", { course: target, count });
      if (details.added === "lectures") return say("lecturesAdded", { course: target, count });
      if (details.schedule) return say("scheduleChanged", { course: target });
      if (details.opensAt) return say("lectureTimeChanged", { course: target });
      return say("syllabusChanged", { course: target });
    }
    case "syllabus.removed": {
      const title = asText(details.title);
      if (title) return say(details.part === "chapter" ? "chapterRemoved" : "lectureRemoved", { course: target, title: words.text(title) });
      return say(details.part === "subject" ? "subjectRemoved" : "partRemoved", { course: target });
    }
    case "lecture.freeChanged":
      return say(to ? "lectureFree" : "lectureNotFree", { course: target });
    case "lecture.videoChanged":
      return say("lectureVideoChanged", { course: target });

    case "grade.created":
      return say("gradeCreated", { grade: target });
    case "grade.changed": {
      const [before, after] = [asObject(from)?.isHidden, asObject(to)?.isHidden];
      if (before === true && after === false) return say("gradeShown", { grade: target });
      if (before === false && after === true) return say("gradeHidden", { grade: target });
      return say("gradeChanged", { grade: target });
    }
    case "mentor.changed": {
      if (targetType !== "site") return say(from === null ? "mentorAdded" : "mentorChanged", { name: target });
      if (targetId === "mentors") return say("mentorOrder");
      const [added, removed] = [asObject(details.added), asObject(details.removed)];
      if (added) return say("mentorSubjectAdded", { name: words.text(asText(added.name)) });
      if (removed) return say("mentorSubjectRemoved", { name: words.text(asText(removed.name)) });
      return say("mentorSubjectsChanged");
    }
    case "banner.changed":
      return say("bannersChanged");
    case "faq.changed":
      return say("faqsChanged");
    case "policy.changed":
      return say(targetId === "privacy" ? "privacyChanged" : targetId === "refund" ? "refundChanged" : "termsChanged");
    case "settings.changed":
      return say(targetId === "hero" ? "heroChanged" : targetId === "contact" ? "siteContactChanged" : "siteDisplayChanged");

    case "qb.classChanged":
    case "qb.subjectChanged": {
      const isClass = action === "qb.classChanged";
      if (details.subjectOrder) return say("qbSubjectOrder");
      if (details.archived) return say(isClass ? "qbClassArchived" : "qbSubjectArchived");
      const [before, after] = [asText(from), asText(to)];
      if (!before) return say(isClass ? "qbClassAdded" : "qbSubjectAdded", { name: words.text(after) });
      return say(isClass ? "qbClassRenamed" : "qbSubjectRenamed", { from: words.text(before), to: words.text(after) });
    }

    case "paymentNumber.changed": {
      const provider = words.provider(targetId);
      const number = asString(asObject(to)?.number);
      return number ? say("paymentNumberSet", { provider, number }) : say("paymentNumberRemoved", { provider });
    }
    case "payment.confirmed":
      return say(details.outcome === "settled" ? "paymentConfirmed" : "paymentNotSettled", {
        order: asString(details.orderNumber),
        amount: words.price(asNumber(details.amountTaka)),
      });
    case "payment.rejected":
      return say("paymentRejected", { order: asString(details.orderNumber) });
    case "correction.made": {
      const sums = { order: asString(details.orderNumber), amount: words.price(asNumber(details.amountTaka)) };
      if (details.kind === "neverCame") return say("paymentNeverCame", sums);
      return details.toOrder ? say("paymentMoved", { ...sums, to: asString(details.toOrder) }) : say("paymentTakenOff", sums);
    }
    case "event.replayed":
      return say("eventReplayed");
    case "sampleData.added":
      return say("sampleData");
    default:
      return say("other", { action });
  }
}
