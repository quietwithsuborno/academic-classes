import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PolicyPage } from "@/components/policy/policy-page";
import { siteConfig } from "@/config/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Policy");
  return { title: `${t("titles.privacy")} | ${siteConfig.name}` };
}

// লেখা প্রকাশ হয়েছে কি না (Mock panel) cookie দেখে (D-09)
export const instant = false;

export default function Page() {
  return <PolicyPage policyKey="privacy" />;
}
