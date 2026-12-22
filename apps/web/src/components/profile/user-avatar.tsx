"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { useMockAvatar } from "./mock-avatar";

/** গোল ছবি: বদলানো ছবি থাকলে সেটা, নাহলে নামের প্রথম অক্ষর (header, portal-এর বার, D-12) */
export function UserAvatar({ userId, name, className }: { userId: string; name: string; className?: string }) {
  const src = useMockAvatar(userId);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-semibold text-secondary-foreground",
        className
      )}
    >
      {/* data URL, তাই next/image-এর optimization লাগে না (`unoptimized`) */}
      {src ? <Image src={src} alt="" fill unoptimized className="object-cover" /> : name.charAt(0)}
    </span>
  );
}
