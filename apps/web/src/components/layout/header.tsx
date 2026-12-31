import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LayoutDashboardIcon, ShoppingCartIcon } from "lucide-react";
import { AccountMenu } from "@/components/auth/account-menu";
import { LoginButton } from "@/components/auth/login-dialog";
import { Button } from "@/components/ui/button";
import { mainNav, routes } from "@/config/site";
import { isLocale, defaultLocale } from "@/i18n/config";
import { showsLanguageSwitch } from "@/lib/display";
import { formatNumber } from "@/lib/format";
import { usesApi } from "@/lib/api/session";
import { getAuth } from "@/lib/auth";
import { getCartCount } from "@/lib/buying";
import { hasPaymentNews } from "@/lib/notifications";
import { getDisplay, getSiteContact } from "@/lib/public-site";
import { CartNavLink } from "./cart-nav-link";
import { LanguageToggle } from "./language-toggle";
import { Logo } from "./logo";
import { ExtraNavLinks } from "./extra-nav-links";
import { HeaderLoginButton } from "./header-login-button";
import { MobileMenu } from "./mobile-menu";
import { NavLink } from "./nav-link";
import { ThemeToggle } from "./theme-toggle";

// Sticky header (Spec B-01), wireframe 01/02/06/07।
// Server component: ভাষা, লেখা আর login অবস্থা এখানে পড়া হয়,
// শুধু যে অংশে click লাগে (ভাষা, theme, ☰) সেগুলো client component।
// lg (1024px)-এর নিচে mobile layout, উপরে desktop layout (D-10)।
// Mobile layout-এর ভেতরে tablet (md, 768–1023px): ☰ লুকানো, logo বাঁয়ে আর nav link দেখা যায় (D-58)।
export async function Header() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Header");
  const th = await getTranslations("Hero"); // বই ও স্টেশনারি, ই-বুক-এর লেখা hero-র সাথে একই
  const auth = await getAuth();
  const isLoggedIn = auth.status !== "visitor";
  // Cart-এর সংখ্যা (D-122), চালু ভাষার অঙ্কে
  const cartCount = await getCartCount();
  const cartCountText = formatNumber(cartCount, locale);
  const cart = {
    // countText: বাংলা অঙ্ক ("২টি"); count: English-এর plural ("1 course" / "2 courses")
    label: cartCount > 0 ? t("cartCount", { count: cartCount, countText: cartCountText }) : t("cart"),
    countText: cartCount > 0 ? cartCountText : null,
  };
  // কোর্স না থাকা user-এর ঘণ্টা নেই, তাই তার পেমেন্টের পথ আর খবর এই menu-তে
  const payments =
    usesApi() && auth.status === "user"
      ? { href: routes.payments, label: t("myPayments"), newsText: (await hasPaymentNews()) ? t("paymentNews") : null }
      : undefined;
  // Profile-এর ছবি + menu (user ও student); লেখা server-এ (D-32)
  const accountMenu = isLoggedIn ? (
    <AccountMenu
      userId={auth.user.id}
      name={auth.user.name}
      mascot={auth.user.mascot}
      labels={{ trigger: t("accountMenu", { name: auth.user.name }), logout: t("logout") }}
      payments={payments}
      // D-12: login করা সবার "আমার প্রোফাইল"; কোর্স না থাকলে public page-এ (PF-B09)
      profile={{
        href: auth.status === "student" ? routes.profile : routes.accountProfile,
        label: (await getTranslations("Portal"))("myProfile"),
      }}
    />
  ) : null;

  const [contact, { everyPage }] = await Promise.all([getSiteContact(), getDisplay()]);
  const booksHref = contact?.booksHref;
  const showLanguageSwitch = showsLanguageSwitch(everyPage, locale);

  const navItems = mainNav.filter((item) => item.labelKey !== "mentors" || everyPage.showMentorsLink).map((item) => ({
    href: item.href,
    label: t(`nav.${item.labelKey}`),
  }));

  return (
    <header className="sticky top-0 z-40 px-2 pt-2 lg:px-6">
      {/* ---------- Mobile ---------- */}
      <div className="flex h-[57px] items-center gap-1.5 rounded-full bg-card px-1.5 shadow-(--clay-shadow) sm:gap-2 md:pl-5 lg:hidden">
        <MobileMenu
          items={navItems}
          openLabel={t("openMenu")}
          title={t("menuTitle")}
          // Phone-এ student-এর profile ছবি নেই (জায়গা নেই, D-62), তাই লগআউট ☰-এ (D-117)
          logoutLabel={auth.status === "student" ? t("logout") : undefined}
          // Phone-এ cart ☰-এ, সবার জন্য (D-127)
          cart={{
            href: routes.cart,
            text: t("cart"),
            label: cart.label,
            countText: cart.countText,
            opensLogin: !isLoggedIn,
          }}
        />
        {/* Phone-এ ☰ + logo মাঝখানে; tablet (md, 768px) থেকে ☰ নেই, logo বাঁয়ে, পরে nav link (D-58) */}
        {/* Phone-এ logo একটু ছোট (৩২px উঁচু, ~৮৮px চওড়া), visitor আর student-এ একই মাপ (D-63);
            tablet থেকে আগের ৪০px। `[&_img]` দিয়ে শুধু header-এর logo, footer-এরটা না। */}
        <Logo className="flex-1 justify-center md:flex-none md:shrink-0 md:justify-start [&_img]:h-8 md:[&_img]:h-10" />
        <nav
          aria-label={t("mainNav")}
          className="hidden flex-1 gap-[22px] pl-3 text-base font-medium md:flex"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              className="flex min-h-11 items-center"
            />
          ))}
        </nav>
        {/* Student-এর ড্যাশবোর্ড (D-62): phone-এ শুধু icon (৪৪px গোল-কোণা pink বাক্স), যাতে
            logo জায়গা পায়; tablet থেকে icon + লেখা। একই icon ভাসমান button আর desktop
            header-এর ড্যাশবোর্ডেও, তাই চেনা। Phone-এ লেখা sr-only: screen reader পড়ে। */}
        {auth.status === "student" && (
          <Button
            asChild
            className="size-11 shrink-0 p-0 text-sm font-semibold md:w-auto md:gap-1.5 md:px-2.5"
          >
            <Link href={routes.dashboard} title={t("dashboard")}>
              <LayoutDashboardIcon aria-hidden="true" className="size-[22px] md:size-[18px]" />
              <span className="sr-only md:not-sr-only">{t("dashboard")}</span>
            </Link>
          </Button>
        )}
        {showLanguageSwitch && <LanguageToggle locale={locale} variant="compact" label={t("switchLanguage")} />}
        {everyPage.showThemeSwitch && <ThemeToggle label={t("toggleTheme")} />}
        {/* Cart: tablet থেকে header-এ; phone-এ ☰-এর ভেতরে, যাতে এখানে "লগইন"-এর জায়গা হয় (D-127) */}
        <div className="hidden md:flex">
          <CartLink label={t("cart")} isLoggedIn={isLoggedIn} cart={cart} />
        </div>
        {/* Visitor-এর "লগইন" phone/tablet-এও (D-126, আগের D-116 বদলানো): page খুলেই চোখে পড়ে; নিচের
            ভাসমান "লগইন" এলে মিলিয়ে যায়। Logout-এর পর focus এখানে (desktop-এরটা তখন লুকানো) */}
        {!isLoggedIn && <HeaderLoginButton>{t("login")}</HeaderLoginButton>}
        {/* Profile ছবি: user-এ সব মাপে; student-এ tablet থেকে (phone-এ ড্যাশবোর্ড icon আছে, D-117) */}
        {accountMenu && (
          <div className={auth.status === "student" ? "hidden md:flex" : "flex"}>{accountMenu}</div>
        )}
      </div>

      {/* ---------- Desktop ---------- */}
      <div className="mx-auto hidden h-[65px] max-w-[calc(var(--container-page)-3rem)] items-center gap-6 rounded-full bg-card pr-2.5 pl-7 shadow-(--clay-shadow) lg:flex">
        <Logo className="shrink-0" />

        <nav
          aria-label={t("mainNav")}
          className="flex flex-1 gap-[22px] text-base font-medium"
        >
          {navItems.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} />
          ))}
          {/* Home ছাড়া সব page-এ: বই ও স্টেশনারি ↗, ই-বুক (L-B13, D-72) */}
          <ExtraNavLinks
            books={booksHref ? { href: booksHref, label: th("booksAndStationery"), externalLabel: th("booksExternalLabel") } : null}
            ebook={everyPage.showEbooksLink ? { href: routes.ebooks, label: th("ebook") } : null}
          />
        </nav>

        <div className="flex items-center gap-3">
          {showLanguageSwitch && <LanguageToggle locale={locale} variant="full" label={t("switchLanguage")} />}
          {everyPage.showThemeSwitch && <ThemeToggle label={t("toggleTheme")} />}
          <CartLink label={t("cart")} isLoggedIn={isLoggedIn} cart={cart} />

          {/* Student: ড্যাশবোর্ড + profile ছবি; user (কোর্স নেই): শুধু profile ছবি (spec 18 Nov, D-B17) */}
          {auth.status === "student" && (
            <Button asChild className="h-11 px-[18px] text-base font-semibold">
              <Link href={routes.dashboard}>
                <LayoutDashboardIcon className="size-[18px]" />
                {t("dashboard")}
              </Link>
            </Button>
          )}
          {accountMenu ?? (
            // A-03 login popup (A-1)
            <LoginButton focusAfterLogout className="h-11 px-[22px] text-base font-semibold">
              {t("login")}
            </LoginButton>
          )}
        </div>
      </div>
    </header>
  );
}

// Login ছাড়া cart icon চাপলে cart page না, login popup (DEC-01)
function CartLink({
  label,
  isLoggedIn,
  cart,
  focusAfterLogout = false,
}: {
  label: string;
  isLoggedIn: boolean;
  /** Login করা থাকলে: সংখ্যা-সহ পড়ার নাম আর badge-এর লেখা */
  cart: { label: string; countText: string | null };
  focusAfterLogout?: boolean;
}) {
  const icon = <ShoppingCartIcon aria-hidden="true" className="size-[22px]" />;

  if (!isLoggedIn) {
    return (
      // Login-এর পর cart-এ (A-B03: যে কাজের জন্য login চাওয়া, সেটা চালিয়ে যাওয়া)
      <LoginButton
        variant="outline"
        aria-label={label}
        afterLoginHref={routes.cart}
        focusAfterLogout={focusAfterLogout}
        className="size-11 shrink-0"
      >
        {icon}
      </LoginButton>
    );
  }

  return <CartNavLink href={routes.cart} label={cart.label} countText={cart.countText} />;
}
