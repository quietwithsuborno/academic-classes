import type { PaymentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

/** অবস্থার রং: সফল সবুজ (`success`, ফ্রি কোর্সের মতো, P-03); যাচাই চলছে secondary; মেলেনি/হয়নি destructive */
const tone: Record<PaymentStatus, string> = {
  paid: "bg-success/10 text-success dark:bg-success/15",
  checking: "bg-secondary text-secondary-foreground",
  reviewing: "bg-secondary text-secondary-foreground",
  rejected: "bg-destructive/10 text-destructive",
  failed: "bg-destructive/10 text-destructive",
  expired: "bg-muted text-muted-foreground",
  needsProof: "bg-secondary text-secondary-foreground",
  activating: "bg-success/10 text-success dark:bg-success/15",
  cancelled: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status, label, className }: { status: PaymentStatus; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-bold", tone[status], className)}>
      {label}
    </span>
  );
}
