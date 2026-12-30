import Image from "next/image";
import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { cardHover } from "@/components/common/card";

/** Card দেখানোর জন্য সব লেখা server-এ আগেই চালু ভাষায় বাছা (D-30) */
export type MentorCardData = {
  id: string;
  name: string;
  subject: string;
  /** Admin বন্ধ রাখলে null */
  university: string | null;
  photoUrl: string;
  href: string;
};

// একজন মেন্টরের card (wireframe 01, 02)। পুরো card একটাই link → P-12 (Spec 2.3 #8)।
// কোনো click state নেই, তাই server component।
// Home আর course details (P-03-এর মেন্টর tab) দুই জায়গায়, তাই `mentor/` folder-এ (D-90)।
// `compact`: P-03-এর সরু কলামে desktop-এও ছোট লেখা আর padding (wireframe 02: ৪টি ছোট card)।
export function MentorCard({ mentor, compact = false }: { mentor: MentorCardData; compact?: boolean }) {
  return (
    <Link
      href={mentor.href}
      className={cn(
        "group flex h-full flex-col clay border bg-card p-2.5 text-card-foreground lg:p-3",
        cardHover,
        "focus-visible:-translate-y-0.5 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:focus-visible:translate-y-0"
      )}
    >
      {/* overflow-hidden: zoom-এর সময় বড় হওয়া ছবি এই বর্গের বাইরে যায় না, নিচের লেখা ঢাকে না */}
      <div className="relative aspect-square overflow-hidden rounded-[18px] bg-muted">
        {/* alt ফাঁকা: নাম ঠিক নিচেই লেখা, screen reader-কে একই নাম দুইবার শোনাতে হয় না */}
        <Image
          src={mentor.photoUrl}
          alt=""
          fill
          sizes={compact ? "(min-width: 1024px) 190px, 50vw" : "(min-width: 1536px) 330px, (min-width: 1024px) 280px, 50vw"}
          className="object-cover transition-transform duration-300 ease-out group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-focus-visible:scale-100"
        />
      </div>
      <div className={cn("flex flex-col gap-0.5 px-1 pt-2.5 pb-1", !compact && "lg:gap-1 lg:pt-3.5")}>
        <h3 className={cn("flex items-start gap-0.5 text-[15px] leading-snug font-semibold", !compact && "lg:text-lg")}>
          <span className="min-w-0">{mentor.name}</span>
          <ChevronRightIcon
            aria-hidden="true"
            className={cn(
              "mt-[0.2em] size-4 shrink-0 text-primary transition-transform duration-200 ease-out group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-focus-visible:translate-x-0",
              !compact && "lg:size-5"
            )}
          />
        </h3>
        <p className={cn("text-[13px] text-muted-foreground", !compact && "lg:text-[15px]")}>{mentor.subject}</p>
        {mentor.university && (
          <p className={cn("text-[13px] text-muted-foreground", !compact && "lg:text-sm")}>{mentor.university}</p>
        )}
      </div>
    </Link>
  );
}
