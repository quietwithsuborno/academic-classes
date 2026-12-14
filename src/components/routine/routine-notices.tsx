import { MegaphoneIcon } from "lucide-react";

export type RoutineNoticeRow = { id: string; text: string; meta: string; unread: boolean };

// "রুটিনের নোটিশ" box (RT-B05): বাছাই করা কোর্সের রুটিনে জরুরি বদল (ক্লাস হবে না, সময় বদল), Admin লেখেন;
// নতুনটা উপরে, না-পড়াগুলোর পাশে pink বিন্দু আর মোটা লেখা। কোনো নোটিশ না থাকলে box নেই।
export function RoutineNotices({
  id,
  title,
  newLabel,
  notices,
}: {
  id: string;
  title: string;
  newLabel: string;
  notices: RoutineNoticeRow[];
}) {
  if (notices.length === 0) return null;

  return (
    <section aria-labelledby={id} className="rounded-[10px] border bg-card px-4 pt-3 pb-1.5">
      <h2 id={id} className="mb-1 flex items-center gap-2 text-base font-bold">
        <MegaphoneIcon aria-hidden="true" className="size-[18px] text-primary" />
        {title}
      </h2>
      <ul>
        {notices.map((notice) => (
          <li key={notice.id} className="flex gap-2.5 border-t py-2">
            <span className="mt-[7px] flex w-2 shrink-0 justify-center">
              {notice.unread && <span className="size-2 rounded-full bg-primary" />}
            </span>
            <span className="flex min-w-0 flex-col">
              <span className={notice.unread ? "text-sm font-bold lg:text-[15px]" : "text-sm font-medium lg:text-[15px]"}>
                {notice.unread && <span className="sr-only">{newLabel}: </span>}
                {notice.text}
              </span>
              <span className="text-xs text-muted-foreground">{notice.meta}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
