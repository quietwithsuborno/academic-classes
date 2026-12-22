import Link from "next/link";
import { ArrowRightIcon, ClipboardCheckIcon, TrendingUpIcon, TrophyIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type ResultSummaryData = {
  attempted: { value: string; label: string };
  /** `percent`: গড় % (দাগের জন্য); প্রকাশিত রেজাল্ট না থাকলে null */
  average: { value: string; label: string; percent: number | null };
  /** লিডারবোর্ডে কততম; চাপলে D-07 */
  leaderboard: { value: string; label: string; href: string };
};

// card-গুলো একটু নিচ থেকে ভেসে ওঠে, একটার পর একটা (শুধু transform/opacity, D-39)
const enter = "animate-in fade-in slide-in-from-bottom-3 duration-500 fill-mode-both motion-reduce:animate-none";
const cardClass = "flex min-w-0 flex-col gap-2 rounded-[10px] border p-3 md:gap-3 md:p-5";
const valueClass = "text-[26px] leading-none font-bold tracking-tight md:text-[36px] lg:text-[40px]";
const labelClass = "text-[13px] leading-snug font-medium md:text-[15px]";

function Icon({ icon: IconComponent, onBrand = false }: { icon: LucideIcon; onBrand?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-9 place-items-center rounded-xl md:size-11",
        onBrand ? "bg-white/20 text-white" : "bg-primary/10 text-primary"
      )}
    >
      <IconComponent aria-hidden="true" className="size-[18px] md:size-[22px]" />
    </span>
  );
}

// রেজাল্টের ৩টি সারাংশ (RS-B01): পরীক্ষা দিয়েছ, গড় নম্বর (নিচে % দাগ), লিডারবোর্ডে কততম (গোলাপি gradient card, link)।
// বড় সংখ্যা যাতে এক নজরে চোখে পড়ে (developer, D-211)। বাছাই করা কোর্স (আর বিষয়) ধরে।
export function ResultSummary({ data }: { data: ResultSummaryData }) {
  const percent = data.average.percent;
  return (
    <ul className="grid grid-cols-3 gap-2 md:gap-4">
      <li className={cn(cardClass, enter, "bg-card")}>
        <Icon icon={ClipboardCheckIcon} />
        <span className={valueClass}>{data.attempted.value}</span>
        <span className={cn(labelClass, "text-muted-foreground")}>{data.attempted.label}</span>
      </li>
      <li className={cn(cardClass, enter, "bg-card [animation-delay:80ms]")}>
        <Icon icon={TrendingUpIcon} />
        <span className={valueClass}>{data.average.value}</span>
        <span className={cn(labelClass, "text-muted-foreground")}>{data.average.label}</span>
        {percent !== null && (
          <span aria-hidden="true" className="-mt-0.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full origin-left animate-bar-grow rounded-full bg-primary motion-reduce:animate-none"
              style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            />
          </span>
        )}
      </li>
      <li className={cn(enter, "[animation-delay:160ms]")}>
        <Link
          href={data.leaderboard.href}
          className={cn(
            cardClass,
            "group h-full border-transparent bg-linear-to-br from-brand-bright via-brand-deep to-primary text-white shadow-lg shadow-primary/25",
            "transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/35 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          )}
        >
          <Icon icon={TrophyIcon} onBrand />
          <span className={valueClass}>{data.leaderboard.value}</span>
          <span className={cn(labelClass, "flex items-center gap-1 text-white/90")}>
            {data.leaderboard.label}
            <ArrowRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
            />
          </span>
        </Link>
      </li>
    </ul>
  );
}
