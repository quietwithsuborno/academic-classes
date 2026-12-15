// Mock: লেকচার দেখার page-এর data (D-10)। অধ্যায়, অবস্থা, প্র্যাকটিস `getMockCourseLearning`-এ; এখানে শুধু ভিডিও,
// সাথের file, হোমওয়ার্ক, মন্তব্য। সময় এখনকার থেকে, তাই page-এর `await connection()`-এর পরে (D-96)।
// Backend এলে `/me/courses/:slug/lectures/:id`।

import type { LearningLecture, LearningSubject, LectureComment, LectureFile, LectureWatch } from "@/lib/types";
import { cookies } from "next/headers";
import { getMockAuth } from "./auth";
import { getMockHomework } from "./homework";
import { getMockSeedLastLecture } from "./lecture-progress";
import {
  MOCK_LECTURE_COMMENTS_COOKIE,
  MOCK_LECTURE_REACTIONS_COOKIE,
  decodeMyComments,
  parseReactions,
} from "./lecture-watch-state";

const SAMPLE_VIDEO_URL = "https://www.youtube.com/watch?v=YE7VzlLtp-4";
const SAMPLE_PDF = "/mock/ebooks/sample.pdf";
const HOUR = 3_600_000;

/** লেকচারের id-র শেষ সংখ্যা ("ssc-phy-l5" → ৫); file-এর পাতা ইত্যাদি একটু আলাদা দেখাতে */
const seedOf = (id: string) => Number(/(\d+)$/.exec(id)?.[1] ?? 1);

const file = (pageCount: number): LectureFile => ({ fileUrl: SAMPLE_PDF, pageCount });

export async function getMockLectureWatch(
  courseSlug: string,
  subject: LearningSubject,
  lecture: LearningLecture,
  teacherName: string,
  now: number
): Promise<LectureWatch> {
  const seed = seedOf(lecture.id);
  const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString();
  // হোমওয়ার্ক শুধু বিষয়ের শেষ দেখা লেকচারে, সেই বিষয়ের যেটার সময় এখনো আছে
  const homework =
    lecture.id === getMockSeedLastLecture(courseSlug, subject.id)
      ? (await getMockHomework()).find(
          (item) => item.courseSlug === courseSlug && item.subjectId === subject.id && Date.parse(item.dueAt) > now
        )
      : undefined;

  const plain = (id: string, authorName: string, hoursAgo: number, text: string): LectureComment => ({
    id: `${lecture.id}-${id}`,
    authorName,
    isTeacher: false,
    postedAt: at(hoursAgo),
    text,
    replies: [],
  });
  const sample: LectureComment[] = [
    {
      id: `${lecture.id}-c1`,
      authorName: "তানভীর হাসান",
      isTeacher: false,
      postedAt: at(2),
      text: "১২:৩০-এ যে সূত্রটা বললেন, সেটা আরেকবার বুঝিয়ে দেবেন?",
      replies: [
        {
          id: `${lecture.id}-c1-r1`,
          authorName: teacherName,
          isTeacher: true,
          postedAt: at(1),
          text: "সূত্রটা আসে দুই পাশে একই রাশি যোগ করে। নোটের ৪ নম্বর পাতায় ধাপে ধাপে দেওয়া আছে, দেখে নাও।",
          replies: [],
        },
      ],
    },
    {
      id: `${lecture.id}-c2`,
      authorName: "নাফিসা তাবাসসুম",
      isTeacher: false,
      postedAt: at(26),
      text: "উদাহরণগুলো খুব কাজে লাগল, ধন্যবাদ স্যার।",
      replies: [],
    },
    {
      id: `${lecture.id}-c3`,
      authorName: "সাকিব আল মামুন",
      isTeacher: false,
      postedAt: at(50),
      text: "শেষের অঙ্কটা বোর্ড বইয়ের কোন অনুশীলনীর?",
      replies: [
        {
          id: `${lecture.id}-c3-r1`,
          authorName: teacherName,
          isTeacher: true,
          postedAt: at(49),
          text: "এই অধ্যায়ের প্রথম অনুশীলনীর।",
          replies: [],
        },
      ],
    },
    plain("c4", "ফারহানা ইয়াসমিন", 74, "পরের লেকচারে কি এই অংশের আরো অঙ্ক থাকবে?"),
    plain("c5", "আরিফুল ইসলাম", 98, "নোটটা খুব গোছানো, পড়তে সুবিধা হলো।"),
    plain("c6", "মেহেদী হাসান", 122, "১৮ মিনিটের অঙ্কটা আমার মেলেনি, উত্তর কি ঠিক আছে?"),
    plain("c7", "সাদিয়া আফরিন", 146, "বুঝিয়ে বলার ধরনটা অনেক ভালো লেগেছে।"),
    plain("c8", "রাকিবুল হক", 170, "এখান থেকে কি বোর্ড পরীক্ষায় সৃজনশীল আসে?"),
    plain("c9", "তাসনিম জাহান", 194, "দ্বিতীয় উদাহরণটা দুইবার দেখে বুঝলাম।"),
    plain("c10", "ইমরান হোসেন", 218, "প্র্যাকটিস পরীক্ষাটা দিয়েছি, ভালো হয়েছে।"),
  ];

  // নিজের লেখা মন্তব্য (cookie) উপরে, উত্তর যার যার মন্তব্যের নিচে
  const store = await cookies();
  const auth = await getMockAuth();
  const myName = auth.status === "visitor" ? "" : auth.user.name;
  const mine = decodeMyComments(store.get(MOCK_LECTURE_COMMENTS_COOKIE)?.value).filter((item) => item.lectureId === lecture.id);
  const written = (parentId: string | null): LectureComment[] =>
    mine
      .filter((item) => item.parentId === parentId)
      .map((item) => ({ id: item.id, authorName: myName, isTeacher: false, postedAt: item.postedAt, text: item.text, replies: [] }));
  const comments = [...written(null).reverse(), ...sample].map((item) => ({
    ...item,
    replies: [...item.replies, ...written(item.id)],
  }));
  const myReaction = parseReactions(store.get(MOCK_LECTURE_REACTIONS_COOKIE)?.value).get(lecture.id) ?? null;

  return {
    lectureId: lecture.id,
    videoUrl: SAMPLE_VIDEO_URL,
    durationSeconds: (lecture.durationMinutes ?? 30) * 60,
    files: {
      slides: file(20 + (seed % 3) * 2),
      // আর্কাইভে মূলত ক্লাস লেকচার; নোট Admin দিলে তবেই (D-243)
      classNote: lecture.recordedYear && seed % 3 !== 1 ? null : file(10 + (seed % 4)),
      // হাতে লেখা নোট সব লেকচারে থাকে না
      handNote: lecture.recordedYear || seed % 3 === 0 ? null : file(6 + (seed % 3)),
    },
    homework: homework ? { id: homework.id, dueAt: homework.dueAt } : null,
    reactions: { likes: 100 + seed * 8 + (myReaction === "like" ? 1 : 0), mine: myReaction },
    commentCount: comments.reduce((total, item) => total + 1 + item.replies.length, 0),
    comments,
  };
}
