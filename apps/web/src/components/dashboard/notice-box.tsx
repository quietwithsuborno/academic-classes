import Link from "next/link";
import { cn } from "@/lib/utils";

export type NoticeRow = {
  id: string;
  href: string;
  title: string;
  /** "সাকিব হাসান · এসএসসি পদার্থবিজ্ঞান · ১ ঘণ্টা আগে" / "Admin · ৫ ঘণ্টা আগে" */
  meta: string;
  unread: boolean;
};

// নোটিশ box (D-B18): Admin/শিক্ষকের হাতে লেখা সবচেয়ে নতুন ৩টি; না পড়াগুলোর পাশে pink বিন্দু আর গাঢ় লেখা,
// উপরে "[x] নতুন"; শিরোনাম এক লাইনে (বেশি হলে …)। শুধু desktop — mobile-এ নোটিশ ঘণ্টায় (D-B21)।
export function NoticeBox({
  notices,
  labels,
  allHref,
  className,
}: {
  notices: NoticeRow[];
  labels: { title: string; newCount: string | null; all: string; empty: string; unread: string };
  allHref: string;
  className?: string;
}) {
  return (
    <section aria-labelledby="notice-title" className={cn("flex-col gap-2 clay-tint rounded-[28px] bg-tint-yellow px-[18px] pt-3.5 pb-[18px]", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="notice-title" className="flex items-center gap-2.5 text-[21px] font-bold">
          {labels.title}
          {labels.newCount && (
            <span className="rounded-full bg-primary px-3 text-sm leading-7 font-semibold text-primary-foreground">
              {labels.newCount}
            </span>
          )}
        </h2>
        <Link href={allHref} className="flex min-h-11 items-center text-base font-semibold hover:underline">
          {labels.all}
        </Link>
      </div>
      {notices.length === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-2xl bg-card/75 px-3.5 py-6 text-center text-sm text-muted-foreground">{labels.empty}</p>
      ) : (
        <ul className="flex flex-1 flex-col justify-between gap-2">
          {notices.map((notice) => (
            <li key={notice.id}>
              <Link
                href={notice.href}
                className="flex items-start gap-2.5 rounded-2xl bg-card/75 px-3.5 py-[9px] transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span
                  className={cn("mt-2 size-2 shrink-0 rounded-full", notice.unread ? "bg-primary" : "bg-transparent")}
                >
                  {notice.unread && <span className="sr-only">{labels.unread}</span>}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={cn("truncate text-base", notice.unread ? "font-bold" : "font-medium")}>{notice.title}</span>
                  <span className="truncate text-sm text-muted-foreground">{notice.meta}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
