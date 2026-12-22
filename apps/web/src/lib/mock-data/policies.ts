// Mock নীতিমালা (P-14–P-16): Admin panel আর API আসা পর্যন্ত। লেখা wireframe-এর (8 Dec); [ ]-এর ভেতরের অংশ
// client/আইনজীবী ঠিক করবেন (spec-এর Open items)। Backend এলে `/policies/:key`।

import type { PolicyDocument, PolicyKey } from "@/lib/types";

const updatedAt = "2027-01-01T00:00:00+06:00";

const policies: Record<PolicyKey, PolicyDocument> = {
  privacy: {
    key: "privacy",
    published: true,
    updatedAt,
    summary: [
      {
        bn: "নাম, মোবাইল নম্বর ও পড়াশোনার তথ্য নিই শুধু ক্লাস, পরীক্ষা ও যোগাযোগের জন্য।",
        en: "We collect your name, mobile number and study data only for classes, exams and contact.",
      },
      { bn: "আপনার তথ্য আমরা বিক্রি করি না।", en: "We never sell your data." },
      {
        bn: "চাইলে আপনার তথ্য দেখতে, ঠিক করতে বা মুছতে বলতে পারেন।",
        en: "You can ask to see, correct or delete your data.",
      },
    ],
    sections: [
      {
        id: "what-we-collect",
        title: { bn: "আমরা কী তথ্য নিই", en: "What we collect" },
        points: [
          { bn: "Google থেকে: নাম, email ও ছবি", en: "From Google: name, email and photo" },
          {
            bn: "আপনার দেওয়া: মোবাইল ও অভিভাবকের মোবাইল নম্বর, ঠিকানা, শ্রেণি, স্কুল বা কলেজ",
            en: "From you: your and your guardian's mobile number, address, class, school or college",
          },
          {
            bn: "পড়াশোনার: ক্লাস দেখা, পরীক্ষা, হোমওয়ার্ক ও রেজাল্ট",
            en: "Study data: classes watched, exams, homework and results",
          },
          { bn: "পেমেন্ট ও লগইন করা ডিভাইসের তথ্য", en: "Payments and the devices you log in from" },
        ],
      },
      {
        id: "why",
        title: { bn: "কেন নিই", en: "Why we collect it" },
        points: [
          { bn: "ক্লাস, পরীক্ষা ও রেজাল্ট দেখাতে", en: "To show classes, exams and results" },
          { bn: "পেমেন্ট যাচাই করতে", en: "To verify payments" },
          {
            bn: "পড়াশোনা নিয়ে আপনার বা অভিভাবকের সাথে যোগাযোগ করতে",
            en: "To contact you or your guardian about your studies",
          },
        ],
      },
      {
        id: "who-sees",
        title: { bn: "কে দেখতে পারে", en: "Who can see it" },
        points: [
          { bn: "আপনার শিক্ষক ও আমাদের অনুমোদিত কর্মী", en: "Your teachers and our authorised staff" },
          {
            bn: "লিডারবোর্ডে অন্য শিক্ষার্থীরা শুধু [নাম, ছবি ও নম্বর] দেখে",
            en: "On the leaderboard other students see only [your name, photo and marks]",
          },
          {
            bn: "[পেমেন্ট, ভিডিও ও hosting-এর জন্য যে প্রতিষ্ঠানের সেবা নিই]",
            en: "[Services we use for payments, video and hosting]",
          },
        ],
      },
      {
        id: "under-18",
        title: { bn: "১৮ বছরের কম বয়সীদের তথ্য", en: "Data of people under 18" },
        points: [
          { bn: "[অভিভাবকের সম্মতি নিয়ে account খোলার নিয়ম]", en: "[Rules for opening an account with a guardian's consent]" },
          {
            bn: "অভিভাবক চাইলে সন্তানের তথ্য দেখতে বা মুছতে বলতে পারেন",
            en: "A guardian can ask to see or delete their child's data",
          },
        ],
      },
      {
        id: "how-long",
        title: { bn: "তথ্য কতদিন রাখি", en: "How long we keep it" },
        points: [
          { bn: "[account চালু থাকা পর্যন্ত; বন্ধের পর [১] বছর]", en: "[While the account is active; [1] year after it closes]" },
        ],
      },
      {
        id: "your-rights",
        title: { bn: "আপনার অধিকার", en: "Your rights" },
        points: [
          { bn: "প্রোফাইল থেকে তথ্য দেখা ও বদলানো", en: "See and change your data from your profile" },
          { bn: "তথ্য বা account মুছতে আমাদের জানানো", en: "Ask us to delete your data or account" },
        ],
      },
      {
        id: "changes",
        title: { bn: "নীতি বদলালে", en: "If this policy changes" },
        points: [
          {
            bn: "এই page-এ নতুন তারিখ বসবে; বড় বদল হলে নোটিশ দেব",
            en: "The date on this page will change; for big changes we will post a notice",
          },
        ],
      },
    ],
  },
  refund: {
    key: "refund",
    published: true,
    updatedAt,
    summary: [
      {
        bn: "কেনার [৭] দিনের মধ্যে আর [২০]%-এর কম ক্লাস দেখলে টাকা ফেরত চাওয়া যায়।",
        en: "You can ask for a refund within [7] days of buying if you have watched less than [20]% of the classes.",
      },
      {
        bn: "দুইবার টাকা কাটলে বাড়তি টাকা পুরোটা ফেরত।",
        en: "If you were charged twice, the extra amount is refunded in full.",
      },
      {
        bn: "আবেদনের [৭] কর্মদিবসের মধ্যে টাকা ফেরত।",
        en: "Refunds are made within [7] working days of the request.",
      },
    ],
    sections: [
      {
        id: "when-refund",
        title: { bn: "কখন টাকা ফেরত পাবেন", en: "When you get a refund" },
        points: [
          {
            bn: "কেনার [৭] দিনের মধ্যে, আর কোর্সের [২০]%-এর কম ক্লাস দেখলে",
            en: "Within [7] days of buying, if you have watched less than [20]% of the course",
          },
          { bn: "একই কোর্সের জন্য দুইবার টাকা কাটলে", en: "If you were charged twice for the same course" },
          { bn: "কোর্স আমরা বন্ধ করে দিলে", en: "If we close the course" },
        ],
      },
      {
        id: "when-not",
        title: { bn: "কখন ফেরত পাবেন না", en: "When there is no refund" },
        points: [
          { bn: "[৭] দিন পার হয়ে গেলে", en: "After [7] days" },
          { bn: "কোর্সের [২০]% বা বেশি ক্লাস দেখে ফেললে", en: "If you have watched [20]% or more of the course" },
          { bn: "শর্তাবলি ভাঙার কারণে account বন্ধ হলে", en: "If the account was closed for breaking the terms" },
        ],
      },
      {
        id: "how-to-apply",
        title: { bn: "কীভাবে আবেদন করবেন", en: "How to apply" },
        points: [
          {
            bn: "যোগাযোগ page-এর form-এ \"টাকা ফেরত\" বেছে বা WhatsApp-এ জানান",
            en: "Choose \"Refund\" in the contact form, or message us on WhatsApp",
          },
          { bn: "অর্ডার নম্বর আর যে নম্বর থেকে টাকা দিয়েছেন তা দিন", en: "Give the order number and the number you paid from" },
        ],
      },
      {
        id: "how-paid",
        title: { bn: "টাকা কীভাবে ও কবে ফেরত যাবে", en: "How and when the money is returned" },
        points: [
          {
            bn: "যে উপায়ে দিয়েছিলেন সেখানেই, আবেদনের [৭] কর্মদিবসের মধ্যে",
            en: "To the same method you paid with, within [7] working days",
          },
          { bn: "[bKash-এর charge ফেরত হবে কি না]", en: "[Whether the bKash charge is refunded]" },
        ],
      },
      {
        id: "return",
        title: { bn: "রিটার্ন", en: "Returns" },
        points: [
          {
            bn: "টাকা ফেরতের সাথে সাথে কোর্সটি আপনার account থেকে সরে যাবে",
            en: "Once refunded, the course is removed from your account",
          },
        ],
      },
    ],
  },
  terms: {
    key: "terms",
    published: true,
    updatedAt,
    summary: [
      {
        bn: "একটি account একজনের জন্য, সর্বোচ্চ ২টি ডিভাইসে লগইন।",
        en: "One account is for one person, logged in on at most 2 devices.",
      },
      {
        bn: "ভিডিও, নোট বা প্রশ্ন কপি, রেকর্ড বা শেয়ার করা যাবে না।",
        en: "Videos, notes and questions must not be copied, recorded or shared.",
      },
      {
        bn: "পরীক্ষায় অসৎ উপায় নিলে পরীক্ষা বাতিল হতে পারে।",
        en: "Cheating in an exam can cancel the exam.",
      },
    ],
    sections: [
      {
        id: "account",
        title: { bn: "Account", en: "Account" },
        points: [
          { bn: "Google দিয়ে account খোলা হয়; তথ্য সঠিক দিতে হবে", en: "Accounts are opened with Google; the details you give must be correct" },
          { bn: "একটি account একজনের জন্য, সর্বোচ্চ ২টি ডিভাইসে", en: "One account per person, on at most 2 devices" },
        ],
      },
      {
        id: "courses-payment",
        title: { bn: "কোর্স ও পেমেন্ট", en: "Courses and payment" },
        points: [
          { bn: "টাকা মিলে গেলে তবেই কোর্স চালু হয়", en: "A course unlocks only after the payment is confirmed" },
          { bn: "[কোর্স কতদিন দেখা যাবে]", en: "[How long a course stays available]" },
          { bn: "টাকা ফেরতের নিয়ম:", en: "Refund rules:", linkTo: "refund" },
        ],
      },
      {
        id: "content-use",
        title: { bn: "ভিডিও ও নোটের ব্যবহার", en: "Use of videos and notes" },
        points: [
          { bn: "শুধু নিজের পড়াশোনার জন্য", en: "Only for your own studies" },
          { bn: "কপি, রেকর্ড, শেয়ার বা বিক্রি করা যাবে না", en: "No copying, recording, sharing or selling" },
        ],
      },
      {
        id: "exams-live",
        title: { bn: "পরীক্ষা ও লাইভ ক্লাস", en: "Exams and live classes" },
        points: [
          { bn: "পরীক্ষায় অসৎ উপায় নিলে পরীক্ষা বাতিল হতে পারে", en: "Cheating can cancel the exam" },
          { bn: "লাইভ চ্যাটে ভদ্র থাকতে হবে; নম্বর বা link দেওয়া যাবে না", en: "Be polite in live chat; no phone numbers or links" },
        ],
      },
      {
        id: "account-closing",
        title: { bn: "Account বন্ধ হওয়া", en: "Closing an account" },
        points: [
          { bn: "শর্ত ভাঙলে account সাময়িক বা স্থায়ীভাবে বন্ধ হতে পারে", en: "Breaking the terms can suspend or close the account" },
          { bn: "[আপত্তি জানানোর উপায়]", en: "[How to appeal]" },
        ],
      },
      {
        id: "liability",
        title: { bn: "আমাদের দায়", en: "Our responsibility" },
        points: [
          { bn: "[server বা ইন্টারনেট সমস্যায় ক্লাস বা পরীক্ষা থামলে কী হবে]", en: "[What happens if a class or exam stops because of a server or internet problem]" },
        ],
      },
      {
        id: "law",
        title: { bn: "আইন", en: "Law" },
        points: [{ bn: "বাংলাদেশের আইন অনুযায়ী", en: "Governed by the laws of Bangladesh" }],
      },
    ],
  },
};

/** `refundPublished: false` = Mock panel-এর "রিফান্ড নীতি প্রকাশ হয়নি" (wireframe 25) */
export function getMockPolicy(key: PolicyKey, { refundPublished = true } = {}): PolicyDocument {
  const policy = policies[key];
  return key === "refund" && !refundPublished ? { ...policy, published: false } : policy;
}
