import Image from "next/image";
import Link from "next/link";
import { routes, siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

// Light mode-এ কালো লেখার logo, dark mode-এ সাদা লেখার logo (D-13)।
// দুটোই HTML-এ থাকে, CSS (dark: class) ঠিক করে কোনটা দেখাবে,
// তাই page খোলার সময় ভুল logo ঝলক দেয় না।
/** `href` না দিলে website-এর home; প্রশ্নব্যাংকে প্রশ্নব্যাংকের ড্যাশবোর্ড (wireframe Q-01) */
export function Logo({ className, href = routes.home }: { className?: string; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-11 min-w-0 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        className
      )}
    >
      <LogoImage className="h-10" />
    </Link>
  );
}

/** শুধু ছবি (link ছাড়া), যেমন login popup-এ; উচ্চতা `className`-এ (যেমন "h-10") */
export function LogoImage({ className }: { className?: string }) {
  const { light, dark, width, height } = siteConfig.logo;

  return (
    <>
      <Image
        src={light}
        alt={siteConfig.name}
        width={width}
        height={height}
        loading="eager"
        className={cn("w-auto max-w-full object-contain dark:hidden", className)}
      />
      <Image
        src={dark}
        alt={siteConfig.name}
        width={width}
        height={height}
        loading="eager"
        className={cn("hidden w-auto max-w-full object-contain dark:block", className)}
      />
    </>
  );
}
