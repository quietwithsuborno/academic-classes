"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOutIcon, MenuIcon, ShoppingCartIcon } from "lucide-react";
import { useOpenLoginFor } from "@/components/auth/login-dialog";
import { useMockLogout } from "@/components/auth/use-mock-logout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isActivePath } from "./nav-link";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type Props = {
  items: { href: string; label: string }[];
  openLabel: string;
  title: string;
  /** থাকলে menu-র নিচে "লগআউট" (phone-এ student, D-117) */
  logoutLabel?: string;
  /** Phone-এ cart header-এ না, এখানে (D-127) */
  cart: {
    href: string;
    /** চোখে দেখা লেখা: "কার্ট" */
    text: string;
    /** পড়ার নাম, সংখ্যা-সহ ("কার্ট, ২টি কোর্স") */
    label: string;
    /** সংখ্যার pill-এর লেখা; ফাঁকা হলে null */
    countText: string | null;
    /** Login ছাড়া চাপলে login popup, login-এর পর cart-এ (DEC-01, A-B03) */
    opensLogin: boolean;
  };
};

// Mobile-এর ☰ menu: বাম দিক থেকে Sheet খোলে, ভেতরে কোর্সসমূহ, মেন্টর আর কার্ট (D-127; phone-এর
// header-এ cart-এর জায়গায় এখন "লগইন")। Link চাপলে Sheet নিজে থেকে বন্ধ হয় (SheetClose)।
// Tablet (md) থেকে ☰ লুকানো, কারণ সেখানে একই link header-এই দেখা যায় (D-58)।
// চালু page-এর link pink পটভূমিতে, aria-current="page" (D-60)।
export function MobileMenu({ items, openLabel, title, logoutLabel, cart }: Props) {
  const pathname = usePathname();
  const { logout, isPending } = useMockLogout();
  const openLoginFor = useOpenLoginFor();
  const [open, setOpen] = useState(false);
  // Visitor-এর "কার্ট": আগে menu পুরো বন্ধ হয়ে focus ☰-এ ফেরে, তারপর login popup খোলে — তাহলে popup
  // বন্ধ হলে focus ☰-এ ফেরে (menu-র ভেতরের button তখন আর থাকে না)
  const loginAfterCloseRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const cartActive = isActivePath(pathname, cart.href);
  const cartContent = (
    <>
      <ShoppingCartIcon aria-hidden="true" className="size-5" />
      <span className="flex-1">{cart.text}</span>
      {cart.countText && (
        <span
          aria-hidden="true"
          className={cn(
            "flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold",
            cartActive ? "bg-background text-primary" : "bg-primary text-primary-foreground"
          )}
        >
          {cart.countText}
        </span>
      )}
    </>
  );
  const itemClass =
    "flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-base font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          aria-label={openLabel}
          className="size-11 shrink-0 md:hidden"
        >
          <MenuIcon className="size-[22px]" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        className="w-72"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          if (!loginAfterCloseRef.current) return;
          loginAfterCloseRef.current = false;
          // Radix নিজে ☰-এ focus দেয় এই handler-এর পরে; login popup খোলার মুহূর্তের focus-ই তার
          // "ফেরার জায়গা", তাই নিজে আগে ☰-এ focus দিয়ে তারপর popup
          event.preventDefault();
          triggerRef.current?.focus();
          openLoginFor(cart.href);
        }}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <nav aria-label={title} className="flex flex-col gap-1 px-4">
          {items.map((item) => {
            const active = isActivePath(pathname, item.href);
            return (
              <SheetClose asChild key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg px-3 text-base font-medium transition-colors hover:bg-accent hover:text-accent-foreground",
                    active && "bg-secondary font-semibold text-primary"
                  )}
                >
                  {item.label}
                </Link>
              </SheetClose>
            );
          })}
          {cart.opensLogin ? (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={cart.label}
              onClick={() => {
                loginAfterCloseRef.current = true;
                setOpen(false);
              }}
              className={itemClass}
            >
              {cartContent}
            </button>
          ) : (
            <SheetClose asChild>
              <Link
                href={cart.href}
                aria-label={cart.label}
                aria-current={cartActive ? "page" : undefined}
                className={cn(itemClass, cartActive && "bg-primary font-semibold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
              >
                {cartContent}
              </Link>
            </SheetClose>
          )}
        </nav>
        {logoutLabel && (
          <div className="mt-auto border-t px-4 py-4">
            <SheetClose asChild>
              <button
                type="button"
                onClick={logout}
                disabled={isPending}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-base font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
              >
                <LogOutIcon aria-hidden="true" className="size-5" />
                {logoutLabel}
              </button>
            </SheetClose>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
