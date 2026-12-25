"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider as NextThemesProvider } from "next-themes";

// Spec B-11: শুরুতে light, phone-এর setting দেখা হবে না (enableSystem=false),
// user-এর বাছাই next-themes নিজেই localStorage-এ মনে রাখে।
// Admin ডার্ক মোড বন্ধ রাখলে (G-25) সাইট সবার কাছে light, আগে যিনি dark বেছেছিলেন তাঁর কাছেও; staff-এর page-এ আগের মতোই।
export function ThemeProvider({ hasDarkMode, children }: { hasDarkMode: boolean; children: React.ReactNode }) {
  const isStaffPage = usePathname().startsWith("/staff");
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      forcedTheme={hasDarkMode || isStaffPage ? undefined : "light"}
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
