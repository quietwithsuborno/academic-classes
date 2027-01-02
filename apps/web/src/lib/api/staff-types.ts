import type { paths } from "./schema";

// Admin-এর page-গুলোর তথ্যের ধরন, API-র নিজের schema থেকে (`pnpm api-client`)।

type GetPath = { [Path in keyof paths]: paths[Path] extends { get: { responses: { 200: unknown } } } ? Path : never }[keyof paths];
type Json<T> = T extends { content: { "application/json": infer Body } } ? Body : never;
type Answer<Path extends GetPath> = paths[Path] extends { get: { responses: { 200: infer Ok } } } ? Json<Ok> : never;

export type StaffCourse = Answer<"/api/v1/staff/courses/{id}">;
export type StaffCourseRow = Answer<"/api/v1/staff/courses">["courses"][number];
export type StaffOutline = Answer<"/api/v1/staff/courses/{id}/outline">;
/** পুরো সিলেবাস একসাথে, যেভাবে প্রকাশিত কোর্সে জমা থাকে */
export type OutlineValue = Json<paths["/api/v1/staff/courses/{id}/outline"]["put"]["requestBody"]>["value"];
export type ClassChangePlan = Answer<"/api/v1/staff/courses/{id}/class-change">;
export type YoutubeVideo = Answer<"/api/v1/staff/youtube/video">;
export type YoutubePlaylist = Answer<"/api/v1/staff/youtube/playlist">;
/** কোন বিষয় কয়টা কোর্সে */
export type SubjectUsage = Answer<"/api/v1/staff/subject-usage">["subjects"];
export type QbClass = Answer<"/api/v1/staff/qb/classes">["classes"][number];
export type StaffGrade = Answer<"/api/v1/staff/grades">["grades"][number];
export type StaffMentor = Answer<"/api/v1/staff/mentors">["mentors"][number];
/** পুরো একজন, বদলানোর জন্য (G-24) */
export type MentorDetails = Answer<"/api/v1/staff/mentors/{id}">;
export type MentorSubject = Answer<"/api/v1/staff/mentor-subjects">["subjects"][number];
export type MentorAccount = Answer<"/api/v1/staff/mentor-accounts">["teachers"][number];
export type SiteTab = "home" | "faqs" | "policies" | "contact" | "display";
/** "সাইটের লেখা"-র একটা ট্যাব (G-25) */
export type SiteDraft<Tab extends SiteTab> = Answer<`/api/v1/staff/site-drafts/${Tab}`>;
export type SiteValue<Tab extends SiteTab> = SiteDraft<Tab>["live"];
export type CourseTeacher = Answer<"/api/v1/staff/courses/{id}/teachers">["teachers"][number];
export type StaffPerson = Answer<"/api/v1/users">["users"][number];
export type StoredImage = NonNullable<StaffCourse["image"]>;
export type ImagePurpose = Json<paths["/api/v1/staff/files"]["post"]["requestBody"]>["purpose"];

export type AttemptList = Answer<"/api/v1/staff/payment-attempts">;
export type PaymentList = Answer<"/api/v1/staff/payments">;
type Corrections = paths["/api/v1/staff/receipts/{id}/corrections/preview"]["post"];
export type CorrectionPreviewRequest = Corrections["requestBody"]["content"]["application/json"];
export type CorrectionPreview = Corrections["responses"][200]["content"]["application/json"];
export type PaymentPeriod = NonNullable<NonNullable<paths["/api/v1/staff/payments"]["get"]["parameters"]["query"]>["period"]>;
export type PaymentNumber = Answer<"/api/v1/staff/payment-numbers">["numbers"][number];
export type PaymentProvider = PaymentNumber["provider"];

type Query<Path extends GetPath> = paths[Path] extends { get: { parameters: { query?: infer Q } } } ? NonNullable<Q> : never;
/** Staff-এর তালিকা, একজন, আমন্ত্রণ আর ইতিহাস (G-28–G-30) */
export type MemberList = Answer<"/api/v1/staff-members">;
export type MemberQuery = Query<"/api/v1/staff-members">;
export type MemberRole = MemberList["staff"][number]["staffRole"];
/** একটা Gmail-এর অবস্থা, staff করার আগে */
export type MemberLookup = Answer<"/api/v1/staff-members/lookup">;
export type MemberDetails = Answer<"/api/v1/staff-members/{id}">;
export type MemberCourse = Answer<"/api/v1/staff-members/{id}/courses">["courses"][number];
export type Invitation = Answer<"/api/v1/staff-invitations">["invitations"][number];
export type History = Answer<"/api/v1/audit-log">;
export type HistoryQuery = Query<"/api/v1/audit-log">;
/** শিক্ষার্থী আর সাধারণ user (G-31) */
export type StudentList = Answer<"/api/v1/students">;
export type StudentQuery = Query<"/api/v1/students">;
/** একজন (G-32); `study` null: কোর্স আর শ্রেণি আনা যায়নি */
export type StudentDetails = Answer<"/api/v1/students/{id}">;
export type StudentHistory = Answer<"/api/v1/students/{id}/history">;

type Numbers = "version" | "draftVersion";
/** একটা কোর্সের দুই ভাগ, যেভাবে save হয়: বর্ণনা (Teacher-ও বদলান) আর বাকিটা (শুধু Admin) */
export type CourseContent = Omit<
  Json<paths["/api/v1/staff/courses/{id}/content"]["put"]["requestBody"]>,
  Numbers
>;
export type CourseListing = Omit<
  Json<paths["/api/v1/staff/courses/{id}/listing"]["put"]["requestBody"]>,
  Numbers
>;
