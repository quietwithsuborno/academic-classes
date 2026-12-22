import { NotFoundView } from "@/components/common/not-found-view";

// Public page-এর ভেতরে notFound() (যেমন অচেনা course slug): header আর footer-সহ (`(public)/layout.tsx`)
export default function PublicNotFound() {
  return <NotFoundView />;
}
