import { ClayPicture, type ClayPictureName } from "@/components/common/clay-picture";
import { cn } from "@/lib/utils";

// ই-বুকের প্রচ্ছদ। আসল ছবি এখনো নেই (spec-এর Open items: "প্রচ্ছদ"), তাই বিষয়ের নামসহ একটা সাধারণ
// প্রচ্ছদ (বইয়ের নাম card-এ নিচেই আছে, তাই এখানে আবার না)। Admin প্রচ্ছদ দিলে এখানে `next/image` বসবে;
// card-এর মাপ একই থাকবে।
// রং আর 3D ছবি বিষয়ের নাম থেকে, তাই এক বিষয়ের সব বই এক রকম দেখায় (D-303)।
const covers: { tint: string; picture: ClayPictureName }[] = [
  { tint: "bg-tint-blue", picture: "books" },
  { tint: "bg-tint-yellow", picture: "book" },
  { tint: "bg-tint-mint", picture: "homework" },
  { tint: "bg-tint-violet", picture: "practice" },
];

export function EbookCover({ subject, className }: { subject: string; className?: string }) {
  const cover = covers[[...subject].reduce((sum, letter) => sum + (letter.codePointAt(0) ?? 0), 0) % covers.length];
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex aspect-[9/8] flex-col items-center justify-center gap-1 overflow-hidden rounded-[18px] p-3",
        cover.tint,
        className
      )}
    >
      <ClayPicture name={cover.picture} className="size-[76px] lg:size-24" />
      <span className="text-center text-[15px] font-bold lg:text-base">{subject}</span>
    </div>
  );
}
