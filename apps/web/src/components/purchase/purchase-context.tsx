import type { ReactNode } from "react";
import Link from "next/link";
import { PlayIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { VideoButton, VideoDialogProvider } from "@/components/video/video-dialog";
import { courseDetailSettings, routes } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getMockCourses } from "@/lib/mock-data/courses";
import { getWhatsappHref } from "@/lib/public-site";
import { getYouTubeId } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import { focusRing, textLink } from "./purchase-parts";

// C-01–C-04-এর page-গুলোর একই server অংশ: ভাষা, লেখা, ধাপের নাম, কোর্সের নাম, "কীভাবে কিনবে" ভিডিও, WhatsApp-এর লাইন।

export async function getPurchaseContext() {
  const rawLocale = await getLocale();
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Purchase");
  const courses = getMockCourses();
  const price = (value: number) => formatPrice(value, locale);
  const courseTitle = (slug: string) => {
    const course = courses.find((item) => item.slug === slug);
    return course ? localize(course.title, locale) : slug;
  };
  const stepLabels = { label: t("steps.label"), steps: [t("steps.cart"), t("steps.payment"), t("steps.done")] };

  const howToBuyId = getYouTubeId(courseDetailSettings.howToBuyVideoUrl);
  const howToBuy: ReactNode = howToBuyId ? (
    <VideoButton
      video={{ videoId: howToBuyId, title: t("howToBuyTitle") }}
      className={cn("flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md text-[15px] font-semibold hover:text-primary", focusRing)}
    >
      <PlayIcon aria-hidden="true" className="size-4 fill-current" />
      {t("howToBuy")}
    </VideoButton>
  ) : null;

  const whatsappHref = await getWhatsappHref();
  const help: ReactNode = whatsappHref
    ? t.rich("help", {
        link: (chunks) => (
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={textLink}>
            {chunks}
          </a>
        ),
      })
    : null;

  const terms: ReactNode = t.rich("checkout.terms", {
    terms: (chunks) => (
      <Link href={routes.terms} className={textLink}>
        {chunks}
      </Link>
    ),
    refund: (chunks) => (
      <Link href={routes.refundPolicy} className={textLink}>
        {chunks}
      </Link>
    ),
  });

  const withVideo = (children: ReactNode) => (
    <VideoDialogProvider isLoggedIn labels={{ close: t("videoClose") }}>
      {children}
    </VideoDialogProvider>
  );

  return { locale, t, courses, price, courseTitle, stepLabels, howToBuy, help, terms, withVideo };
}
