import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfilePage } from "@/components/profile/profile-page";
import { siteConfig } from "@/config/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Profile");
  return { title: `${t("title")} | ${siteConfig.name}` };
}

// Portal-এর page-এর ভেতরের navigation-ও cookie-নির্ভর আর blocking (D-142)
export const instant = false;

// D-12 আমার প্রোফাইল, student (portal-এর sidebar আর tab bar সহ)
export default function StudentProfilePage() {
  return <ProfilePage place="portal" />;
}
