import { defaultLocale, type Locale } from "@/i18n/config";
import type { CourseDeliveryType, SiteDisplay } from "./types";

/** ভাষা বদল বন্ধ থাকলেও যিনি আগে English বেছেছেন তাঁর button থাকে, নইলে বাংলায় ফেরার পথ থাকত না */
export const showsLanguageSwitch = (everyPage: SiteDisplay["everyPage"], locale: Locale) =>
  everyPage.showLanguageSwitch || locale !== defaultLocale;

/** কোর্সের সাজানোর ধরন ১ আর ২ রেকর্ডেড, বাকিগুলো লাইভ */
export const deliveryOf = (layout: 1 | 2 | 3 | 4): CourseDeliveryType => (layout <= 2 ? "recorded" : "live");
