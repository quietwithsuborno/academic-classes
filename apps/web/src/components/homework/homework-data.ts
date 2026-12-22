// হোমওয়ার্ক page-এর server → client data: সব লেখা server-এ চালু ভাষায় তৈরি (D-32)
export type HomeworkItem = {
  id: string;
  courseSlug: string;
  subjectId: string;
  title: string;
  subjectName: string;
  courseName: string;
  marksText: string;
  dueAt: number;
  dueText: string;
  /** সময় পার হলে: "শেষ সময় ছিল ১২ নভেম্বর" */
  missedText: string;
  question: { text: string | null; pdfUrl: string | null };
  submission: {
    at: number;
    text: string;
    files: { name: string; size: string }[];
    /** D-16-এ নিজের জমা দেওয়া খাতা (দেখা না হলে শুধু পাতা, দেখা হলে দাগসহ) */
    scriptHref: string;
    /** null = দেখা হচ্ছে */
    review: { score: string; total: string; scoreLabel: string; scriptHref: string | null; comment: string | null } | null;
  } | null;
};
