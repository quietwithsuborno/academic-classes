import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// খালি অবস্থা এক জায়গায় (D-230, design audit #১০): সবসময় dashed border-এর box, মাঝে লেখা।
// `EmptyNote` = তালিকার ভেতরে এক লাইন; `EmptyState` = পুরো page/অংশ খালি — icon, শিরোনাম, পরের কাজের button।
// Card-এর ভেতরের সারি (যেমন নোটিশ box-এর "কিছু নেই") এর বাইরে, সেটা card-এরই অংশ।

const frame = "rounded-[10px] border border-dashed px-4 text-center";

/** খালি তালিকার বার্তা */
export function EmptyNote({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn(frame, "py-8 text-[15px] text-muted-foreground", className)}>{children}</p>;
}

/** পুরো page বা বড় অংশ খালি: icon (ঐচ্ছিক) → শিরোনাম (ঐচ্ছিক) → লেখা → button (ঐচ্ছিক) */
export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  /** lucide icon, `aria-hidden` সহ; রূপ এখানে বসে */
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(frame, "flex flex-col items-center gap-3 py-10", className)}>
      {icon && <span className="text-muted-foreground [&_svg]:size-8">{icon}</span>}
      {title && <h2 className="text-lg font-bold">{title}</h2>}
      <p className="text-[15px] text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}
