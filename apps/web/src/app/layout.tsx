import type { Metadata, Viewport } from "next";
import { Baloo_Da_2, Hind_Siliguri } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { LoginDialogRoot } from "@/components/auth/login-dialog-root";
import { ProfilePromptRoot } from "@/components/auth/profile-prompt-root";
import { MockPanelRoot } from "@/components/dev/mock-panel-root";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { getDisplay } from "@/lib/public-site";
import "./globals.css";

export const instant = false;

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

// শিরোনামের গোলগাল font (D-303)
const balooDa = Baloo_Da_2({
  subsets: ["bengali", "latin"],
  weight: ["600", "700"],
  variable: "--font-baloo-da",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Academic Classes",
  description: "এসএসসি ও এইচএসসি শিক্ষার্থীদের জন্য অনলাইন কোর্স",
};

// viewport-fit=cover: iPhone-এ page পুরো screen জুড়ে বসে, আর CSS-এর env(safe-area-inset-*) আসল মাপ পায়
// (না দিলে সব inset ০)। নিচের home indicator / landscape-এর notch-এর জায়গা ছাড়ে dock, WhatsApp,
// footer আর body-র padding (H-4, D-133)।
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [locale, { everyPage }] = await Promise.all([getLocale(), getDisplay()]);

  return (
    // suppressHydrationWarning: next-themes <html>-এ "dark" class বসায়, তাই দরকার
    // data-scroll-behavior: globals.css-এ smooth scroll চালু; Next.js page বদলের সময়
    // সেটা সাময়িক বন্ধ রাখে, যাতে নতুন page লাফিয়ে না গিয়ে সোজা উপরে খোলে (D-28)
    <html lang={locale} suppressHydrationWarning data-scroll-behavior="smooth">
      <body className={`${hindSiliguri.variable} ${balooDa.variable} font-sans antialiased`}>
        <NextIntlClientProvider>
          <ThemeProvider hasDarkMode={everyPage.showThemeSwitch}>
            {/* Login popup সব page-এ একটাই (A-03); header আর page-এর button এটা খোলে */}
            <LoginDialogRoot>
              {/* Header/footer route group-এর layout-এ: public page-এ `(public)/layout.tsx` (D-18, D-47),
                  Student portal-এ নিজের উপরের বার আর menu `dashboard/layout.tsx` (D-134) */}
              {children}
              {/* Login-এর পরের তথ্যের popup (A-04): শুধু popup বাকি থাকলে বসে */}
              <ProfilePromptRoot />
              {/* Development-এর Mock panel (A-4): আসল site-এ কিছু render করে না */}
              <MockPanelRoot />
            </LoginDialogRoot>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
