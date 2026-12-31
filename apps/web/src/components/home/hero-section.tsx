import type { CSSProperties } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenIcon, FileTextIcon, PlayIcon } from "lucide-react";
import { routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { getBanners, getDisplay, getHero, getSiteContact } from "@/lib/public-site";
import { cn } from "@/lib/utils";
import { BannerSlider } from "./banner-slider";

// Hero ("পরিচিতি") section — নতুন সাজানো (D-61, developer ও client, 29 Nov)।
// তিনটা অংশ: লেখা (badge, শিরোনাম, বর্ণনা) · banner · button (কোর্সগুলো দেখুন, বই, ই-বুক)।
//   Mobile  (<768):   banner → লেখা → "কোর্সগুলো দেখুন" পুরো চওড়া → বই | ই-বুক (উঁচু box)
//   Tablet  (768+):   লেখা → banner → তিনটা button এক সারিতে সমান মাপে
//   Desktop (1024+):  বামে লেখা + button (৫ ভাগ), ডানে banner (৬ ভাগ)
// বাম অংশের wrapper lg-এর নিচে `display: contents`: তখন লেখা আর button সরাসরি বাইরের
// flex-এর সদস্য, তাই CSS `order` দিয়ে banner তাদের মাঝে বা আগে বসতে পারে।
// পটভূমি: খাতার মতো হালকা ঘর (`notebookGridStyle`, নিচে), স্থির — কোনো animation নেই।
export async function HeroSection() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Hero");
  const [banners, content, contact, { everyPage }] = await Promise.all([
    getBanners("home", locale),
    getHero(),
    getSiteContact(),
    getDisplay(),
  ]);
  const booksHref = contact?.booksHref;

  const eyebrow = content.eyebrow ? localize(content.eyebrow, locale) : null;
  const subtitle = content.subtitle ? localize(content.subtitle, locale) : null;
  const title = splitHighlight(
    localize(content.title, locale),
    content.highlight ? localize(content.highlight, locale) : null
  );

  return (
    <section
      aria-label={t("sectionLabel")}
      className="relative -mt-[65px] overflow-hidden rounded-b-[36px] bg-hero pt-[65px] shadow-[inset_0_-14px_24px_rgb(150_20_90/0.09)] lg:-mt-[73px] lg:rounded-b-[56px] lg:pt-[73px]"
    >
      {/* খাতার ঘর: শুধু সাজসজ্জা, কিনারার দিকে মিলিয়ে যায় */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={notebookGridStyle}
      />

      <div
        className={cn(
          "relative mx-auto flex max-w-page flex-col gap-5 px-4 pt-5 pb-7 md:gap-6 md:px-6 md:pt-8 md:pb-10 lg:gap-12 lg:pt-14 lg:pb-24",
          // Banner না থাকলে ডান পাশ ফাঁকা থাকত, তাই তখন এক কলাম
          banners.length > 0 && "lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center"
        )}
      >
        {/* ---------- বাম অংশ (desktop-এ এক কলাম, নিচে contents) ---------- */}
        <div className="contents lg:flex lg:flex-col lg:gap-7">
          {/* লেখা: mobile-এ banner-এর পরে, tablet ও desktop-এ সবার আগে */}
          <div className="order-2 md:order-1 lg:order-none">
            {eyebrow && (
              <p className="mb-3 inline-flex rounded-full bg-card px-3.5 py-1 text-[13px] font-semibold text-secondary-foreground lg:mb-4 lg:text-sm">
                {eyebrow}
              </p>
            )}
            <h1 className="text-[30px] leading-[1.25] font-bold text-balance md:text-[36px] lg:text-[46px] lg:leading-[1.22]">
              {title.before}
              {title.highlight && (
                <span className="text-secondary-foreground">{title.highlight}</span>
              )}
              {title.after}
            </h1>
            {subtitle && (
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground lg:mt-3 lg:text-lg">
                {subtitle}
              </p>
            )}
          </div>

          {/* Button: সব মাপে banner-এর পরে বা পাশে */}
          <div
            className={cn(
              "order-3 grid grid-cols-2 gap-2.5 md:gap-3 lg:order-none lg:grid-cols-2",
              tabletColumns[1 + (booksHref ? 1 : 0) + (everyPage.showEbooksLink ? 1 : 0)],
              // Banner ছাড়া এক কলাম; button যেন পুরো চওড়ায় টেনে না যায়
              banners.length === 0 && "lg:max-w-[560px]"
            )}
          >
            <Link
              href={routes.courses}
              className={cn(
                floatingBase,
                "col-span-2 flex h-[52px] items-center justify-center gap-2 rounded-full bg-primary px-5 text-[17px] font-semibold text-primary-foreground clay-fill md:col-span-1 lg:col-span-2 lg:h-14 lg:text-lg"
              )}
            >
              <PlayIcon aria-hidden="true" className="size-5 fill-current" />
              {t("browseCourses")}
            </Link>
            {booksHref && (
              <a
                href={booksHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t("booksExternalLabel")}
                className={cn(floatingBase, quickLinkClass, !everyPage.showEbooksLink && "col-span-2 md:col-span-1 lg:col-span-2")}
              >
                <BookOpenIcon aria-hidden="true" className={iconClass} />
                <span className="lg:whitespace-nowrap">
                  {t("booksAndStationery")}
                  <span aria-hidden="true"> ↗</span>
                </span>
              </a>
            )}
            {/* দুটোর একটা না থাকলে অন্যটা পুরো জায়গা নেয় */}
            {everyPage.showEbooksLink && (
              <Link href={routes.ebooks} className={cn(floatingBase, quickLinkClass, !booksHref && "col-span-2 md:col-span-1 lg:col-span-2")}>
                <FileTextIcon aria-hidden="true" className={iconClass} />
                <span className="lg:whitespace-nowrap">{t("ebook")}</span>
              </Link>
            )}
          </div>
        </div>

        {/* ---------- Banner: mobile-এ সবার আগে, tablet-এ লেখার পরে, desktop-এ ডানে ---------- */}
        <div className={cn("order-1 min-w-0 md:order-2 lg:order-none", banners.length === 0 && "hidden")}>
          <BannerSlider
            banners={banners}
            decorated
            // Desktop-এ banner সর্বোচ্চ ~৬১০px (hero-র ৬ ভাগ, D-61); tablet ও phone-এ পুরো চওড়া
            sizes="(min-width: 1536px) 720px, (min-width: 1024px) 620px, 100vw"
            labels={{
              region: t("bannerRegion"),
              prev: t("prevBanner"),
              next: t("nextBanner"),
            }}
          />
        </div>
      </div>
    </section>
  );
}

/** Tablet-এ button এক সারিতে, যতগুলো আছে তত কলাম */
const tabletColumns: Record<number, string> = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };

// ---------- খাতার ঘর (D-61) ----------
// ২৮px-এর হালকা pink রেখার ঘর, graph paper-এর মতো; ছবি file লাগে না, দুটো gradient-এই আঁকা।
// রং --primary-র ১০%: dark mode-এ --primary নিজেই উজ্জ্বল pink, তাই আলাদা নিয়ম লাগে না।
// Mask: মাঝখানে স্পষ্ট, কিনারার দিকে মিলিয়ে যায়। পুরোপুরি স্থির, browser একবার আঁকে (D-39)।
// globals.css-এ না রেখে inline style: সেখানে রাখা নিয়ম developer-এর browser-এ পৌঁছাচ্ছিল না,
// আর component-এর নিজের style হলে অন্য file-এর ওপর নির্ভর থাকে না (29 Nov)।
const gridLine = "color-mix(in srgb, var(--primary) 10%, transparent)";
const gridMask =
  "radial-gradient(ellipse 75% 85% at 50% 45%, #000 35%, transparent 100%)";
const notebookGridStyle: CSSProperties = {
  backgroundImage: `linear-gradient(${gridLine} 1px, transparent 1px), linear-gradient(90deg, ${gridLine} 1px, transparent 1px)`,
  backgroundSize: "28px 28px",
  backgroundPosition: "center top",
  maskImage: gridMask,
  WebkitMaskImage: gridMask,
};

/**
 * শিরোনামকে তিন ভাগে ভাঙে: highlight-এর আগে, highlight, পরে।
 * Highlight না থাকলে বা শিরোনামে না মিললে পুরো শিরোনাম `before`-এ (কিছু ভাঙে না)।
 */
function splitHighlight(title: string, highlight: string | null) {
  const index = highlight ? title.indexOf(highlight) : -1;
  if (!highlight || index === -1) {
    return { before: title, highlight: null, after: "" };
  }
  return {
    before: title.slice(0, index),
    highlight,
    after: title.slice(index + highlight.length),
  };
}

// B-12: "ভেসে থাকা" button — নরম ছায়া; hover/চাপ দিলে একটু ওঠে আর চারপাশে
// pink আভা ছড়ায় (`.hero-glow`, globals.css)। Reduce motion-এ ওঠা বন্ধ, আভা থাকে।
const floatingBase =
  "hero-glow hover:-translate-y-0.5 active:-translate-y-0.5 focus-visible:outline-none motion-reduce:hover:translate-y-0 motion-reduce:active:translate-y-0";

// বই ও স্টেশনারি / ই-বুক: phone-এ উঁচু box (icon উপরে, wireframe 02);
// tablet থেকে ৫২px উঁচু button (icon পাশে), "কোর্সগুলো দেখুন"-এর সমান মাপের সারিতে।
// ১০২৪px-এ desktop-এর প্রতিটা button ~২০৫px; English "Books & Stationery ↗" যেন দুই লাইনে
// না ভাঙে, তাই lg-তে ফাঁক একটু কম আর লেখা এক লাইনে (headless Chromium-এ মাপা)।
const quickLinkClass =
  "clay-soft flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-[26px] bg-card p-3 text-center text-base leading-tight font-semibold text-secondary-foreground md:h-[52px] md:min-h-0 md:flex-row md:rounded-full md:px-3 md:py-0 md:text-[15px] lg:h-14 lg:gap-1.5 lg:px-2.5 xl:text-base";

const iconClass = "size-7 shrink-0 md:size-5";
