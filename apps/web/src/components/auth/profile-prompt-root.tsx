import { getLocale, getTranslations } from "next-intl/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { localize } from "@/lib/localized";
import { getMockGrades, getMockGroups } from "@/lib/mock-data/grades";
import { getMockProfile } from "@/lib/mock-data/profile";
import { getLoginPrompt } from "@/lib/api/login-prompt";
import { LoginPromptDialog } from "./login-prompt";
import { ProfilePromptDialog } from "./profile-prompt";

// A-04 তথ্যের popup (spec 5.5): root layout-এ। শুধু login-এর পরে popup বাকি থাকলে (cookie-র
// `popupPending`, D-125) client অংশ বসে; login-এর `router.refresh()`-এ এটা নতুন করে হিসাব হয়, তাই
// login popup বন্ধ হতেই এটা খোলে। শেষ হলে আবার refresh, তখন এখানে null।
export async function ProfilePromptRoot() {
  const [record, prompt] = await Promise.all([getMockProfile(), getLoginPrompt()]);
  if (!record?.popupPending && !prompt) return null;

  const [t, tm, rawLocale] = await Promise.all([getTranslations("ProfilePrompt"), getTranslations("Mascot"), getLocale()]);
  const mascot = {
    pick: tm("pick"),
    hint: tm("hint"),
    later: tm("later"),
    names: { boy: tm("boy"), girl: tm("girl") },
    done: tm("done"),
    failed: tm("failed"),
    close: t("close"),
  };
  const locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  if (prompt) {
    return (
      <LoginPromptDialog
        asksMascot={prompt.asksMascot}
        grades={prompt.grades.map((grade) => ({ slug: grade.id, name: localize(grade.name, locale) }))}
        labels={{ ...mascot, title: t("title"), pickGrade: t("pickGrade") }}
      />
    );
  }
  if (!record) return null;
  const kinds = ["school", "college", "any"] as const;

  return (
    <ProfilePromptDialog
      initialProfile={record.profile}
      grades={getMockGrades().map((grade) => ({
        slug: grade.slug,
        name: localize(grade.name, locale),
        institution: grade.institution,
        hasGroups: grade.hasGroups,
      }))}
      groups={getMockGroups().map((group) => ({ slug: group.slug, name: localize(group.name, locale) }))}
      labels={{
        title: t("title"),
        close: t("close"),
        fullName: t("fullName"),
        fullNamePlaceholder: t("fullNamePlaceholder"),
        mobile: t("mobile"),
        guardianMobile: t("guardianMobile"),
        mobilePlaceholder: t("mobilePlaceholder"),
        address: t("address"),
        addressPlaceholder: t("addressPlaceholder"),
        grade: t("grade"),
        group: t("group"),
        institution: Object.fromEntries(kinds.map((kind) => [kind, t(`institution.${kind}`)])) as Record<
          (typeof kinds)[number],
          string
        >,
        institutionPlaceholder: Object.fromEntries(
          kinds.map((kind) => [kind, t(`institutionPlaceholder.${kind}`)])
        ) as Record<(typeof kinds)[number], string>,
        save: t("save"),
        mascot,
        errors: {
          mobile: t("errors.mobile"),
          nameShort: t("errors.nameShort"),
          addressShort: t("errors.addressShort"),
          sameMobile: t("errors.sameMobile"),
        },
      }}
    />
  );
}
