"use client";

import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { StaffNavLink } from "./staff-nav";
import { StaffNavList } from "./staff-nav-list";

// Mobile/tablet-এ staff-এর menu: উপরের বারের ☰ চাপলে বাঁ দিক থেকে sheet, ভেতরে sidebar-এর একই তালিকা।
// Desktop (lg)-এ ☰ লুকানো, তখন বাঁয়ে sidebar। Staff-এর কাজ মূলত desktop-এ (spec 2.2), তাই নিচের tab bar নেই।
export function StaffMobileMenu({ items, openLabel, title }: { items: StaffNavLink[]; openLabel: string; title: string }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" aria-label={openLabel} className="size-11 shrink-0 lg:hidden">
          <MenuIcon className="size-[22px]" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72" aria-describedby={undefined}>
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <nav aria-label={title} className="px-4 pb-4">
          <StaffNavList items={items} wrapItem={(node) => <SheetClose asChild>{node}</SheetClose>} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
