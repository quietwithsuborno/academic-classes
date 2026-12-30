import Image from "next/image";
import { cn } from "@/lib/utils";

/** `public/brand/3d/`-এর ছবি (নতুন look, D-303)। সবগুলো বর্গাকার। */
export type ClayPictureName =
  | "atom"
  | "book"
  | "books"
  | "calc"
  | "dna"
  | "flask"
  | "homework"
  | "magnet"
  | "marks"
  | "practice"
  | "trophy";

/** 3D ছবি: শুধু সাজ, তাই screen reader পড়ে না। মাপ `className`-এ ("size-16")। */
export function ClayPicture({ name, className }: { name: ClayPictureName; className?: string }) {
  return (
    <Image
      src={`/brand/3d/${name}.webp`}
      alt=""
      aria-hidden="true"
      width={280}
      height={280}
      sizes="112px"
      className={cn("clay-pic shrink-0 object-contain", className)}
    />
  );
}
