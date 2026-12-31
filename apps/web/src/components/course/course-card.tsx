import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { outlineButton } from "@/components/common/buttons";
import { cardHover } from "@/components/common/card";

/** Card দেখানোর জন্য সব লেখা server-এ আগেই চালু ভাষায় তৈরি (D-32) */
export type CourseCardData = {
  id: string;
  /** filter-এর জন্য */
  gradeSlug: string;
  isFree: boolean;
  /** দেখানোর জন্য */
  title: string;
  /** এই তিনটা Admin বন্ধ রাখলে null */
  gradeName: string | null;
  /** রেকর্ডেড না লাইভ */
  deliveryText: string | null;
  imageUrl: string;
  href: string;
  badgeText: string | null;
  priceText: string;
  /** ঐচ্ছিক তথ্য (লেকচার, রেটিং, এনরোল্ড); ফাঁকা হলে পুরো লাইন সরে যায় (Spec 2.5) */
  meta: string[];
};

// একটা কোর্সের card (wireframe 01, 02, 05)।
export function CourseCard({
  course,
  detailsLabel,
  className,
  imageSizes = "(min-width: 1536px) 330px, (min-width: 1024px) 280px, 100vw",
}: {
  course: CourseCardData;
  detailsLabel: string;
  className?: string;
  /** `next/image`-এর `sizes`; card নির্দিষ্ট চওড়ার হলে (যেমন P-03-এর পাশে scroll-এর সারি) ছোট ছবি আনতে */
  imageSizes?: string;
}) {
  return (
    <article
      className={cn(
        "group/card flex flex-col clay border bg-card p-3 text-card-foreground",
        cardHover,
        className
      )}
    >
      <div className="relative aspect-video overflow-hidden rounded-[20px] bg-muted">
        {/* ছবি ছাড়া কোর্স সাইটে যায় না; শুধু admin-এর খসড়ায় ফাঁকা থাকতে পারে */}
        {course.imageUrl && (
          <Image
            src={course.imageUrl}
            alt=""
            fill
            sizes={imageSizes}
            className="object-cover transition-transform duration-300 ease-out motion-safe:group-hover/card:scale-105"
          />
        )}
        {course.badgeText && (
          <span
            className={cn(
              "absolute top-2.5 left-2.5 rounded-full px-2.5 py-0.5 text-[13px] font-semibold",
              course.isFree
                ? "bg-success text-success-foreground"
                : "bg-primary text-primary-foreground"
            )}
          >
            {course.badgeText}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-1.5 pt-3 pb-1.5 lg:gap-2">
        {(course.gradeName || course.deliveryText) && (
          <span className="flex flex-wrap gap-1.5 text-[13px]">
            {course.gradeName && <span className="rounded-full bg-secondary px-2 py-px text-secondary-foreground">{course.gradeName}</span>}
            {course.deliveryText && <span className="rounded-full bg-muted px-2 py-px text-muted-foreground">{course.deliveryText}</span>}
          </span>
        )}
        <h3 className="text-[19px] leading-snug font-semibold">{course.title}</h3>
        {course.meta.length > 0 && (
          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            {course.meta.map((item) => (
              <span key={item}>{item}</span>
            ))}
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 lg:pt-2.5">
          <span
            className={cn(
              "text-[19px] font-bold whitespace-nowrap lg:text-xl",
              course.isFree && "text-success"
            )}
          >
            {course.priceText}
          </span>
          <Link
            href={course.href}
            className={cn(outlineButton, "shrink-0 px-3.5 lg:max-xl:px-2.5 lg:max-xl:text-sm")}
          >
            {detailsLabel}
          </Link>
        </div>
      </div>
    </article>
  );
}
