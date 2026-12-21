import type { QbStatus } from "@/lib/types";

/** প্রশ্নের অবস্থার chip-এর রং (Q-02 তালিকা আর Q-03-এর "একই রকম প্রশ্ন" সতর্কতা) */
export const QB_STATUS_STYLE: Record<QbStatus, string> = {
  approved: "bg-success/12 text-success",
  pending: "bg-secondary text-primary",
  draft: "bg-muted text-muted-foreground",
  returned: "border border-primary/50 text-primary",
  reported: "bg-destructive/10 text-destructive",
};
export const qbStatusChip = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap";
