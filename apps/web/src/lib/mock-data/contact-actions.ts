"use server";

import { getTranslations } from "next-intl/server";
import { openQuestionConfig } from "@/config/site";
import { normalizeMobile, validateContact, type ContactErrors, type ContactInput } from "@/lib/contact-validation";
import { usesApi } from "@/lib/api/session";
import { getCurrentLocale } from "@/lib/current-locale";
import { formatDigits, formatNumber } from "@/lib/format";
import { getMockPageSettings } from "./pages";

export type ContactResult = { status: "sent"; sentText: string } | { status: "failed" } | { status: "invalid"; errors: ContactErrors };

/**
 * P-17 বার্তা পাঠানো (mock)। Backend এলে বার্তা Support/Admin-এর কাছে যাবে (ticket বা email);
 * এখন শুধু যাচাই করে "পেয়েছি" বলে। Mock panel-এর "বার্তা যাচ্ছে না" চালু থাকলে ব্যর্থ।
 */
export async function mockSendContact(input: ContactInput): Promise<ContactResult> {
  // আসল API-তে form লুকানো; আগে থেকে খোলা page থেকে এলে "পেয়েছি" বলা যায় না
  if (usesApi()) return { status: "failed" };
  const data: ContactInput = {
    name: String(input?.name ?? ""),
    mobile: String(input?.mobile ?? ""),
    topic: String(input?.topic ?? ""),
    message: String(input?.message ?? ""),
  };
  const errors = validateContact(data);
  if (Object.keys(errors).length > 0) return { status: "invalid", errors };
  if ((await getMockPageSettings()).contactFail) return { status: "failed" };

  const locale = await getCurrentLocale();
  const t = await getTranslations("Contact");
  return {
    status: "sent",
    sentText: t("sentText", {
      hours: formatNumber(openQuestionConfig.contactReplyHours, locale),
      mobile: formatDigits(normalizeMobile(data.mobile), locale),
    }),
  };
}
