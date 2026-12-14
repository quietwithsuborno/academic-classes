import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircleIcon, LockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LoginButton } from "@/components/auth/login-dialog";
import { buildEbookCards, getEbookLockedLabels } from "@/components/ebook/ebook-data";
import { FocusHeader } from "@/components/common/focus-header";
import { EbookReader } from "@/components/ebook/ebook-reader";
import { EBOOK_ZOOM_STEPS } from "@/components/ebook/ebook-zoom";
import { RetryButton } from "@/components/ebook/retry-button";
import { CourseThumb } from "@/components/purchase/purchase-parts";
import { filledButtonLg, outlineButtonLg } from "@/components/common/buttons";
import { routes, siteConfig } from "@/config/site";
import { formatNumber, formatPercent } from "@/lib/format";
import { getCurrentLocale } from "@/lib/current-locale";
import { localize } from "@/lib/localized";
import { getMockAuth } from "@/lib/mock-data/auth";
import { getMockEbook } from "@/lib/mock-data/ebooks";
import { getMockPageSettings } from "@/lib/mock-data/pages";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const ebook = getMockEbook(slug);
  const t = await getTranslations("Ebooks");
  const locale = await getCurrentLocale();
  return { title: `${ebook ? localize(ebook.title, locale) : t("pageTitle")} | ${siteConfig.name}` };
}

// কেনা কি না, login, Mock panel — সব cookie দেখে (D-09)
export const instant = false;

// P-13 ই-বুক পড়া (wireframe 13–18): site-এর header/footer ছাড়া পুরো screen, `(focus)` group-এ (D-173)।
// অবস্থা: পড়া, ডাউনলোড বন্ধ (button নেই), খোলা যাচ্ছে না (Mock panel), কোর্স কেনা না থাকলে কোন কোর্সে পাওয়া যায়।
export default async function EbookReaderPage({ params }: Props) {
  const { slug } = await params;
  const ebook = getMockEbook(slug);
  if (!ebook) notFound();

  const locale = await getCurrentLocale();
  const t = await getTranslations("Ebooks");
  const tr = await getTranslations("Ebooks.reader");
  const [auth, mockPages, [card]] = await Promise.all([getMockAuth(), getMockPageSettings(), buildEbookCards([ebook])]);
  const isVisitor = auth.status === "visitor";

  const header = {
    title: card.title,
    subtitle: card.meta,
    backHref: routes.ebooks,
    backLabel: tr("back"),
  };

  // কোর্স কেনা নেই (সরাসরি link-এ এলে): তালিকার popup-এর মতো তথ্য
  if (card.readHref === null) {
    const locked = await getEbookLockedLabels();
    return (
      <div className="flex min-h-dvh flex-col bg-muted">
        <FocusHeader {...header} titleAs="h1" />
        <main className="flex flex-1 items-start justify-center px-3 py-8 lg:items-center">
          <section className="flex w-full max-w-[460px] flex-col gap-3 rounded-2xl border bg-card p-5 sm:p-6">
            <span className="inline-flex w-fit items-center gap-1 rounded-md bg-foreground px-2 py-0.5 text-xs font-semibold text-background">
              <LockIcon aria-hidden="true" className="size-3" />
              {locked.withCourse}
            </span>
            <h2 className="text-xl font-bold">{tr("lockedTitle")}</h2>
            <p className="text-[15px]">{locked.lockedText}</p>
            <ul className="divide-y rounded-[10px] border">
              {card.courses.map((course) => (
                <li key={course.slug} className="flex items-center gap-3 p-3">
                  <CourseThumb src={course.imageUrl} className="h-12 w-[72px]" />
                  <div className="min-w-0 flex-1">
                    <p className="leading-snug font-semibold">{course.title}</p>
                    <p className="text-sm text-muted-foreground">{course.priceText}</p>
                  </div>
                  <Link
                    href={course.href}
                    aria-label={t("viewCourseLabel", { title: course.title })}
                    className={cn(outlineButtonLg, "min-h-11 shrink-0 px-4")}
                  >
                    {locked.viewCourse}
                  </Link>
                </li>
              ))}
            </ul>
            {isVisitor && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                {locked.alreadyBought}
                <LoginButton
                  variant="link"
                  afterLoginHref={null}
                  className="h-11 px-1 text-sm font-semibold text-foreground underline underline-offset-4"
                >
                  {locked.login}
                </LoginButton>
              </p>
            )}
          </section>
        </main>
      </div>
    );
  }

  // খোলা যাচ্ছে না (wireframe 17, 18)
  if (mockPages.ebookError) {
    return (
      <div className="flex min-h-dvh flex-col bg-muted">
        <FocusHeader {...header} titleAs="h1" />
        <main className="flex flex-1 items-center justify-center px-4 py-10">
          <div role="alert" className="flex max-w-[400px] flex-col items-center gap-2 text-center">
            <span className="mb-1 flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircleIcon aria-hidden="true" className="size-7" />
            </span>
            <h2 className="text-lg font-bold">{tr("errorTitle")}</h2>
            <p className="text-muted-foreground">{tr("errorText")}</p>
            <RetryButton className={cn(filledButtonLg, "mt-3")}>{tr("retry")}</RetryButton>
          </div>
        </main>
      </div>
    );
  }

  const pages = Array.from({ length: ebook.pageCount }, (_, index) => index + 1);
  return (
    <EbookReader
      totalPages={ebook.pageCount}
      downloadHref={ebook.downloadable ? ebook.pdfUrl : null}
      downloadName={`${ebook.slug}.pdf`}
      isVisitor={isVisitor}
      header={header}
      labels={{
        download: tr("download"),
        // অঙ্ক চালু ভাষায় (ICU-র সাধারণ `{page}` বাংলা অঙ্ক দেয় না)
        pageOf: pages.map((page) =>
          tr("pageOf", { page: formatNumber(page, locale), total: formatNumber(ebook.pageCount, locale) })
        ),
        pageLabel: pages.map((page) => tr("pageLabel", { page: formatNumber(page, locale) })),
        zoom: EBOOK_ZOOM_STEPS.map((step) => formatPercent(step, locale)),
        zoomLevel: EBOOK_ZOOM_STEPS.map((step) => tr("zoomLevel", { percent: formatPercent(step, locale) })),
        pageNav: tr("pageNav"),
        prevPage: tr("prevPage"),
        nextPage: tr("nextPage"),
        zoomOut: tr("zoomOut"),
        zoomIn: tr("zoomIn"),
        fullscreen: tr("fullscreen"),
        exitFullscreen: tr("exitFullscreen"),
        sampleNote: tr("sampleNote"),
      }}
    />
  );
}
