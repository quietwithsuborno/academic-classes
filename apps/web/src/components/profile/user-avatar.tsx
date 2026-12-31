"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { MascotPicture } from "@/components/common/mascot";
import type { Mascot } from "@/lib/types";
import { useMockAvatar } from "./mock-avatar";

/**
 * গোল ছবি: বদলানো ছবি থাকলে সেটা, নাহলে বাছা চরিত্রের মুখ (`mascot` দিলে, D-304), নাহলে নামের প্রথম অক্ষর
 * (header, portal-এর বার, D-12)
 */
export function UserAvatar({
  userId,
  name,
  mascot = null,
  className,
}: {
  userId: string;
  name: string;
  mascot?: Mascot | null;
  className?: string;
}) {
  const src = useMockAvatar(userId);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-secondary font-semibold text-secondary-foreground",
        !src && mascot && "bg-tint-blue",
        className
      )}
    >
      {/* data URL, তাই next/image-এর optimization লাগে না (`unoptimized`) */}
      {src ? (
        <Image src={src} alt="" fill unoptimized className="object-cover" />
      ) : mascot ? (
        <MascotPicture mascot={mascot} eager className="absolute top-[3%] left-1/2 w-[168%] -translate-x-1/2" />
      ) : (
        name.charAt(0)
      )}
    </span>
  );
}
