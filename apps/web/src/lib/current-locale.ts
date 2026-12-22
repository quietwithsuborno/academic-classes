import { getLocale } from "next-intl/server";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";

/** চালু ভাষা (server-এ), অচেনা হলে default — P-13–P-17-এর page আর component */
export async function getCurrentLocale(): Promise<Locale> {
  const rawLocale = await getLocale();
  return isLocale(rawLocale) ? rawLocale : defaultLocale;
}
