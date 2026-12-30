import type { ReactNode } from "react";
import { MascotPicture } from "@/components/common/mascot";
import type { Mascot } from "@/lib/types";
import { cn } from "@/lib/utils";

// স্বাগতম আর তার পাশে মাস্কট (D-304): শিক্ষার্থী যেটা বেছেছে, না বাছলে দুজন একসাথে। Desktop-এ নিচের card-এর পেছন থেকে
// কোমর পর্যন্ত উঠে আসে (`tucked`; `items-start` না দিলে flex ছবিটাকে মোড়কের উচ্চতায় চেপে খাটো করে); mobile-এ নিচের কিনারা মিলিয়ে যায়, কারণ সেখানে নিচে card নেই।
export function Greeting({
  title,
  mascot,
  tucked = true,
  className,
  children,
}: {
  title: string;
  /** null = এখনো বাছেনি */
  mascot: Mascot | null;
  /** false: নিচে card-এর সারি নেই, সব মাপে কিনারা মিলিয়ে যায় */
  tucked?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const shown: Mascot[] = mascot ? [mascot] : ["boy", "girl"];
  return (
    <div className={cn("relative flex min-h-[104px] items-center lg:min-h-[118px]", className)}>
      <div className="max-w-[58%] min-w-0 md:max-w-[62%] lg:max-w-[56%]">
        <h1 className="text-[25px] leading-snug font-bold lg:text-[34px]">{title}</h1>
        {children}
      </div>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute right-0 -bottom-2.5 flex h-[116px] items-start overflow-hidden [mask-image:linear-gradient(#000_78%,transparent)] min-[87.5rem]:right-6 lg:h-[156px]",
          tucked && "lg:-bottom-7 lg:[mask-image:none]"
        )}
      >
        {shown.map((name) => (
          <MascotPicture
            key={name}
            mascot={name}
            eager
            className={cn(
              "origin-bottom motion-safe:animate-mascot-in",
              shown.length === 1 ? "w-[118px] lg:w-[148px]" : "w-[88px] not-first:-ml-5 lg:w-[142px] lg:not-first:-ml-6"
            )}
          />
        ))}
      </div>
    </div>
  );
}
