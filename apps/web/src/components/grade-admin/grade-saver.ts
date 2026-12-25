import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { StaffGrade, StoredImage } from "@/lib/api/staff-types";
import { textOf, tooLong, type Words, wordsOf } from "@/lib/course-editor/text";
import { DraftSaver, type DraftState, type Snapshot } from "@/lib/draft-saver";

// একটা শ্রেণির form: খসড়া হয়ে জমা থাকে, "সাইটে দিন" চাপলে সাইটে যায়।

export const gradeLimits = { name: 60, description: 200 };
type GradeValue = NonNullable<StaffGrade["draft"]>;
export type GradeForm = Pick<GradeValue, "institution" | "hasGroups" | "isHidden"> & {
  name: Words;
  description: Words;
  icon: StoredImage | null;
};
export type GradeState = DraftState<GradeForm, GradeValue>;
export type GradeSaver = DraftSaver<GradeForm, GradeValue>;

function snapshotOf(grade: StaffGrade): Snapshot<GradeForm> {
  const { version, draftVersion, draft } = grade;
  const { institution, hasGroups, isHidden, name, description } = draft ?? grade;
  return {
    version,
    draftVersion,
    waiting: draft !== null,
    form: {
      institution,
      hasGroups,
      isHidden,
      name: wordsOf(name),
      description: wordsOf(description),
      icon: draft ? grade.draftIcon : grade.icon,
    },
  };
}

const read = ({ institution, hasGroups, isHidden, name, description, icon }: GradeForm) => ({
  value: { institution, hasGroups, iconFileId: icon?.id ?? null, name: textOf(name), description: textOf(description), isHidden },
  held: tooLong(name, gradeLimits.name) || tooLong(description, gradeLimits.description),
});

/** প্রতিটা উত্তরে পুরো তালিকা আসে; তা থেকে এই শ্রেণিটা */
async function pick(id: string, request: Promise<Answered<{ grades: StaffGrade[] }>>): Promise<Answered<Snapshot<GradeForm>>> {
  const answer = await request;
  if (!answer.ok) return answer;
  const grade = answer.data.grades.find((one) => one.id === id);
  return grade ? { ok: true, data: snapshotOf(grade) } : { ok: false, reached: true, code: "NOT_FOUND", error: null };
}

export function gradeSaver(grade: StaffGrade): GradeSaver {
  const { id } = grade;
  const path = { params: { path: { id } } };
  return new DraftSaver<GradeForm, GradeValue>(snapshotOf(grade), {
    read,
    save: (draftVersion, value) =>
      pick(id, ask(api.PUT("/api/v1/staff/grades/{id}", { ...path, body: { draftVersion, value }, signal: answerTime() }))),
    load: () => pick(id, ask(api.GET("/api/v1/staff/grades", { signal: answerTime() }))),
  });
}

/** `apply`: সাইটে দেওয়া; `reset`: বদল বাদ */
export function finishGrade(saver: GradeSaver, id: string, what: "apply" | "reset") {
  const path = { params: { path: { id } } };
  return saver.act(
    ({ version, draftVersion }) => {
      const options = { ...path, body: { version, draftVersion }, signal: answerTime() };
      return pick(
        id,
        what === "apply"
          ? ask(api.POST("/api/v1/staff/grades/{id}/apply", options))
          : ask(api.POST("/api/v1/staff/grades/{id}/reset", options)),
      );
    },
    { needsSaved: what === "apply" },
  );
}
