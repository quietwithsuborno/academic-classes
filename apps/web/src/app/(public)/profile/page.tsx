import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfilePage } from "@/components/profile/profile-page";
import { siteConfig } from "@/config/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Profile");
  return { title: `${t("title")} | ${siteConfig.name}` };
}

// Login-এর অবস্থা cookie থেকে, তাই blocking
export const instant = false;

// D-12 আমার প্রোফাইল, কোর্স না কেনা user (PF-B09): sidebar/tab bar নেই, public header-footer
export default function AccountProfilePage() {
  return <ProfilePage place="public" />;
}
