"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Spec B-11: light-এ চাঁদ, dark-এ সূর্য।
// কোন icon দেখাবে সেটা CSS (dark: class) ঠিক করে, JavaScript না।
// তাই "mounted" state বা effect লাগে না, hydration-এর অমিলও হয় না।
// `rowText` থাকলে পুরো চওড়া সারি, বাঁয়ে সেই লেখা (staff-এর ☰ menu, D-328)।
export function ThemeToggle({ label, rowText }: { label: string; rowText?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      type="button"
      variant="outline"
      aria-label={label}
      className={cn("shrink-0", rowText ? "h-11 w-full justify-between px-4 text-base" : "size-11")}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {rowText}
      <MoonIcon className="size-5 dark:hidden" />
      <SunIcon className="hidden size-5 dark:block" />
    </Button>
  );
}
