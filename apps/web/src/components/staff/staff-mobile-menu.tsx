"use client";

import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { StaffNavLink } from "./staff-nav";
import { StaffNavList } from "./staff-nav-list";

// Mobile/tablet-এ staff-এর menu: উপরের বারের ☰ চাপলে বাঁ দিক থেকে sheet, ভেতরে sidebar-এর একই তালিকা।
// Desktop (lg)-এ ☰ লুকানো, তখন বাঁয়ে sidebar। Staff-এর কাজ মূলত desktop-এ (spec 2.2), তাই নিচের tab bar নেই।
// Phone-এ বারে জায়গা কম, তাই দুই অংশের button (`areas`) আর ভাষা, dark mode (`settings`) এখানে; tablet-এ বারেই (D-328)।
export function StaffMobileMenu({
  items,
  openLabel,
  title,
  areas,
  settings,
}: {
  items: StaffNavLink[];
  openLabel: string;
  title: string;
  areas: React.ReactNode;
  settings: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" aria-label={openLabel} className="size-11 shrink-0 lg:hidden">
          <MenuIcon className="size-[22px]" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-72 outline-none"
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          // Radix link বাদ দিয়ে প্রথম button খোঁজে, সেটা নিচের "ভাষা"; পড়া শুরু হোক menu-র শুরু থেকে
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1 pb-4">
          {/* চালু অংশের button চাপলে একই layout থাকে, তাই menu নিজে বন্ধ করতে হয় */}
          {areas && (
            <div
              className="md:hidden"
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest("a")) setOpen(false);
              }}
            >
              {areas}
            </div>
          )}
          <nav aria-label={title}>
            <StaffNavList items={items} wrapItem={(node) => <SheetClose asChild>{node}</SheetClose>} />
          </nav>
          <div className="flex flex-col gap-2 md:hidden">{settings}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
