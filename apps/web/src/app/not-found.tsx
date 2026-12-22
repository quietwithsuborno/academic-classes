import { Logo } from "@/components/layout/logo";
import { NotFoundView } from "@/components/common/not-found-view";

// অচেনা URL (কোনো route group-এর ভেতরে না, তাই header/footer নেই): উপরে শুধু logo, তারপর একই 404 লেখা।
// Root not-found সব page-এর সাথে পাঠানো হয়, তাই এখানে শুধু server component (Next.js-এর পরামর্শ)।
// `/dashboard/`-এর নিচের অচেনা ঠিকানাও এখানে আসে (D-140)।
export default function NotFound() {
  return (
    <>
      <div className="border-b">
        <div className="mx-auto flex max-w-page items-center px-4 py-2.5 lg:px-6 lg:py-3.5">
          <Logo className="shrink-0" />
        </div>
      </div>
      <NotFoundView />
    </>
  );
}
