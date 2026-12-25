import { api } from "@/lib/api/client";
import { type Answered, answerTime, ask } from "@/lib/api/staff-call";
import type { MentorDetails, StoredImage } from "@/lib/api/staff-types";
import { isBlank, linesOf, readLines, textOf, type Words, wordsOf } from "@/lib/course-editor/text";
import { DraftSaver, type Snapshot } from "@/lib/draft-saver";
import { toEnglishDigits } from "@/lib/profile-validation";
import { getYouTubeId } from "@/lib/youtube";
import { collect, type FormRead, isHeld, readLink, wordsProblem } from "./field-problems";

// G-24 একজন মেন্টরের form (AS-B18)।

/** API-র সীমা (packages/contracts/src/site.ts) */
export const mentorLimits = { name: 100, university: 150, bio: 3000, line: 200, lines: 20, firstYear: 1950 };

type MentorValue = MentorDetails["live"];
export type MentorForm = Pick<MentorValue, "subjectId" | "teacherUserId" | "isHidden"> & {
  name: Words;
  university: Words;
  photo: StoredImage | null;
  /** যে সাল থেকে পড়ান, বাংলা বা ইংরেজি অঙ্কে */
  since: string;
  bio: Words;
  video: string;
  facebook: string;
  youtube: string;
  /** এক লাইনে একটা */
  education: Words;
  experience: Words;
};

export function mentorSnapshot(mentor: MentorDetails): Snapshot<MentorForm> {
  const { version, draftVersion, live, draft } = mentor;
  const { name, university, subjectId, teachingSince, bio, introVideo, facebookUrl, youtubeUrl, education, experience, teacherUserId, isHidden } =
    draft ?? live;
  return {
    version,
    draftVersion,
    waiting: draft !== null,
    onSite: !live.isHidden,
    form: {
      name: wordsOf(name),
      university: wordsOf(university),
      subjectId,
      photo: draft ? mentor.draftPhoto : mentor.photo,
      since: teachingSince ? String(teachingSince) : "",
      bio: wordsOf(bio),
      video: introVideo ? `https://youtu.be/${introVideo}` : "",
      facebook: facebookUrl ?? "",
      youtube: youtubeUrl ?? "",
      education: linesOf(education),
      experience: linesOf(experience),
      teacherUserId,
      isHidden,
    },
  };
}

export function readMentor(form: MentorForm, thisYear: number): FormRead<MentorValue> {
  const { name, university, subjectId, photo, bio, teacherUserId, isHidden } = form;
  const typedYear = toEnglishDigits(form.since.trim());
  const year = Number(typedYear);
  const yearFits = /^\d{4}$/.test(typedYear) && year >= mentorLimits.firstYear && year <= thisYear;
  const introVideo = getYouTubeId(form.video.trim());
  const [facebook, youtube] = [readLink(form.facebook), readLink(form.youtube)];
  const [education, experience] = [form.education, form.experience].map((lines) => readLines(lines, mentorLimits.line, mentorLimits.lines));
  const lineProblem = ({ problem }: typeof education) => (problem === "missing" ? "bangla" : problem);
  return {
    value: {
      name: textOf(name),
      university: textOf(university),
      subjectId,
      photoFileId: photo?.id ?? null,
      teachingSince: yearFits ? year : null,
      bio: isBlank(bio) ? null : textOf(bio),
      introVideo,
      facebookUrl: facebook.value,
      youtubeUrl: youtube.value,
      education: education.value,
      experience: experience.value,
      teacherUserId,
      isHidden,
    },
    problems: collect([
      ["name", wordsProblem(name, mentorLimits.name, { required: true })],
      ["university", wordsProblem(university, mentorLimits.university, { required: true })],
      ["photo", !isHidden && !photo ? "photo" : null],
      ["since", typedYear && !yearFits ? "year" : null],
      ["bio", wordsProblem(bio, mentorLimits.bio)],
      ["video", form.video.trim() && !introVideo ? "video" : null],
      ["facebook", facebook.problem],
      ["youtube", youtube.problem],
      ["education", lineProblem(education)],
      ["experience", lineProblem(experience)],
    ]),
  };
}

export type MentorSaver = DraftSaver<MentorForm, MentorValue>;

async function snapshotIn(request: Promise<Answered<MentorDetails>>): Promise<Answered<Snapshot<MentorForm>>> {
  const answer = await request;
  return answer.ok ? { ok: true, data: mentorSnapshot(answer.data) } : answer;
}

export function mentorSaver(mentor: MentorDetails, thisYear: number): MentorSaver {
  const path = { params: { path: { id: mentor.id } } };
  return new DraftSaver<MentorForm, MentorValue>(mentorSnapshot(mentor), {
    read: (form) => {
      const { value, problems } = readMentor(form, thisYear);
      return { value, held: isHeld(problems) };
    },
    save: (draftVersion, value) =>
      snapshotIn(ask(api.PUT("/api/v1/staff/mentors/{id}", { ...path, body: { draftVersion, value }, signal: answerTime() }))),
    load: () => snapshotIn(ask(api.GET("/api/v1/staff/mentors/{id}", { ...path, signal: answerTime() }))),
  });
}

/** `apply`: সাইটে দেওয়া; `reset`: বদল বাদ */
export const finishMentor = (saver: MentorSaver, id: string, what: "apply" | "reset") =>
  saver.act(
    ({ version, draftVersion }) => {
      const options = { params: { path: { id } }, body: { version, draftVersion }, signal: answerTime() };
      return snapshotIn(
        what === "apply"
          ? ask(api.POST("/api/v1/staff/mentors/{id}/apply", options))
          : ask(api.POST("/api/v1/staff/mentors/{id}/reset", options)),
      );
    },
    { needsSaved: what === "apply" },
  );
