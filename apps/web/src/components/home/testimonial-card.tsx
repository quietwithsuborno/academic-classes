import Image from "next/image";
import { StarIcon } from "lucide-react";
import { getInitial } from "@/lib/person-name";
import { cn } from "@/lib/utils";

/** Card দেখানোর জন্য সব লেখা server-এ আগেই চালু ভাষায় তৈরি */
export type TestimonialCardData = {
  id: string;
  rating: number;
  /** screen reader-এর জন্য, যেমন "৫-এর মধ্যে ৪ তারা" */
  ratingLabel: string;
  text: string;
  studentName: string;
  studentAvatarUrl: string | null;
  /** কোর্স না পাওয়া গেলে null; তখন লাইনটা দেখায় না */
  courseName: string | null;
};

const MAX_STARS = 5;

// একজন শিক্ষার্থীর মতামত (wireframe 01, 02)। চাপার কিছু নেই, তাই server component।
/** Card-এর নরম রং, ক্রম ধরে */
const tints = ["bg-tint-pink", "bg-tint-blue", "bg-tint-yellow"];

export function TestimonialCard({ testimonial, index }: { testimonial: TestimonialCardData; index: number }) {
  return (
    <figure className={cn("flex h-full flex-col gap-3 clay-tint p-5 text-card-foreground lg:p-6", tints[index % tints.length])}>
      {/* পাঁচটা icon screen reader-এ একটা ছবি হিসেবে, একটাই বাক্য পড়ে */}
      <span role="img" aria-label={testimonial.ratingLabel} className="flex gap-0.5">
        {Array.from({ length: MAX_STARS }, (_, index) => (
          <StarIcon
            key={index}
            aria-hidden="true"
            className={cn(
              "size-[17px] lg:size-[18px]",
              index < testimonial.rating
                ? "fill-star text-star"
                : "fill-transparent text-muted-foreground/60"
            )}
          />
        ))}
      </span>

      <blockquote className="text-base leading-relaxed lg:text-[17px]">{testimonial.text}</blockquote>

      <figcaption className="mt-auto flex items-center gap-2.5 pt-1">
        {testimonial.studentAvatarUrl ? (
          <Image
            src={testimonial.studentAvatarUrl}
            alt=""
            width={44}
            height={44}
            className="size-11 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-card font-bold text-secondary-foreground"
          >
            {getInitial(testimonial.studentName)}
          </span>
        )}
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold lg:text-base">{testimonial.studentName}</span>
          {testimonial.courseName && (
            <span className="text-sm text-muted-foreground">{testimonial.courseName}</span>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
