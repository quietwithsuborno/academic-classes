import Image from "next/image";
import type { Mascot } from "@/lib/types";
import { cn } from "@/lib/utils";

const sizes = { boy: { width: 409, height: 900 }, girl: { width: 410, height: 900 } };

/** ছেলে বা মেয়ে চরিত্রের ছবি, মাথা থেকে পা (D-304)। চওড়া `className`-এ; অর্ধেক দেখাতে মোড়কে `overflow-hidden`। */
export function MascotPicture({ mascot, className, eager = false }: { mascot: Mascot; className?: string; eager?: boolean }) {
  return (
    <Image
      src={`/brand/3d/${mascot}.webp`}
      alt=""
      aria-hidden="true"
      {...sizes[mascot]}
      sizes="160px"
      loading={eager ? "eager" : "lazy"}
      className={cn("h-auto max-w-none", className)}
    />
  );
}
