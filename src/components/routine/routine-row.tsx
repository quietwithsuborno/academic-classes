import Link from "next/link";
import { cn } from "@/lib/utils";

export type RoutineRowData = {
  id: string;
  /** "সন্ধ্যা ৭:০০" */
  time: string;
  subject: string;
  /** "লাইভ ক্লাস" / "লাইভ এক্সাম" */
  kindLabel: string;
  chapter: string;
  topic: string;
  /** "৯০ মিনিট" */
  duration: string;
  mentor: string;
  /** এখন চলছে: "ক্লাসে ঢোকো" / "পরীক্ষা দাও" (RT-B04); নইলে null */
  action: { href: string; label: string } | null;
  /** সময় পার (বা পরীক্ষা দেওয়া হয়ে গেছে): চাপা যায় না এমন লেখা — "ক্লাস হয়ে গেছে", "পরীক্ষা দিয়েছ", "পরীক্ষা মিস করেছ"
   *  (developer, D-202); সময় না হলে null, কিছুই দেখায় না */
  status: { label: string; tone: "done" | "missed" } | null;
  past: boolean;
};

/**
 * Desktop টেবিল আর mobile card-এর কলাম একই — শুধু ১২৮০px (xl) থেকে টেবিল। এর নিচে sidebar-সহ content
 * ~৭৩০px, ৭টা কলামে টপিক আর মেন্টর ভেঙে যেত, তাই সেখানে card (D-145)।
 */
export const routineGridClass =
  "xl:grid-cols-[104px_minmax(0,1.1fr)_96px_minmax(0,1.2fr)_88px_minmax(0,1fr)_140px] xl:gap-3";

// রুটিনের একটা সারি (RT-B03): desktop-এ সময় | বিষয় (নিচে ধরনের tag) | অধ্যায় | টপিক | সময়কাল | মেন্টর | button;
// mobile-এ card — বামে সময়, ডানে বিষয় ও tag, "অধ্যায় · টপিক", "সময়কাল · মেন্টর"; tablet-এ button ডানে।
// একই HTML (role="row"/"cell"), রূপ শুধু CSS-এ: mobile-এ লাইনের wrapper `flex`, xl-এ `contents` হয়ে কলাম।
// গোলাপি দাগ আগে চলমান সারিতে স্থির ছিল; এখন যে সারির উপর mouse বা keyboard focus, শুধু সেটায় (developer, D-202)।
// মোটা দেখাতে `ring` — border মোটা করলে সারির মাপ বদলে নিচের সব নড়ে যেত।
export function RoutineRow({ row }: { row: RoutineRowData }) {
  const lastCell = row.action ?? row.status;
  return (
    <div
      role="row"
      className={cn(
        "grid grid-cols-[64px_minmax(0,1fr)] items-start gap-x-3 gap-y-2.5 rounded-[10px] bg-card p-3",
        "md:grid-cols-[88px_minmax(0,1fr)_170px] md:items-center md:px-4",
        routineGridClass,
        "xl:py-3 xl:text-[15px]",
        "border transition-[border-color,box-shadow] hover:border-primary hover:ring-1 hover:ring-primary focus-within:border-primary focus-within:ring-1 focus-within:ring-primary motion-reduce:transition-none",
        row.past && "opacity-70 hover:opacity-100"
      )}
    >
      <span role="cell" className="text-sm leading-[1.35] font-bold xl:text-[15px]">
        {row.time}
      </span>
      <span className="flex min-w-0 flex-col gap-[3px] xl:contents">
        <span role="cell" className="flex flex-wrap items-center gap-2 xl:flex-col xl:items-start xl:gap-1">
          <span className="text-base font-bold xl:text-[15px] xl:font-semibold">{row.subject}</span>
          <span className="rounded bg-muted px-2 py-px text-xs text-muted-foreground">{row.kindLabel}</span>
        </span>
        <span className="flex flex-wrap text-sm xl:contents">
          <span role="cell">{row.chapter}</span>
          <span role="cell" className="before:mx-1 before:content-['·'] xl:before:hidden">
            {row.topic}
          </span>
        </span>
        <span className="flex flex-wrap text-[13px] text-muted-foreground xl:contents xl:text-[15px] xl:text-foreground">
          <span role="cell">{row.duration}</span>
          <span role="cell" className="before:mx-1 before:content-['·'] xl:before:hidden">
            {row.mentor}
          </span>
        </span>
      </span>
      {/* শেষ কলাম: চলছে = button, শেষ = লেখা, সামনে = কিছু না; খালি হলে mobile/tablet-এ জায়গা নেয় না */}
      <span role="cell" className={cn("col-span-2 md:col-span-1", !lastCell && "hidden xl:block")}>
        {row.status && (
          <span
            className={cn(
              "flex min-h-[46px] w-full items-center justify-center rounded-lg border px-3 text-center text-sm leading-tight font-semibold",
              row.status.tone === "missed"
                ? "border-destructive/40 bg-destructive/10 text-destructive"
                : "border-border bg-muted text-muted-foreground"
            )}
          >
            {row.status.label}
          </span>
        )}
        {row.action && (
          <Link
            href={row.action.href}
            className="flex h-[46px] w-full items-center justify-center rounded-lg bg-primary px-3 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {row.action.label}
          </Link>
        )}
      </span>
    </div>
  );
}
