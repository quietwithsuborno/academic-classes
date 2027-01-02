import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { BookOpenIcon, ChevronRightIcon, CreditCardIcon, LaptopIcon, MessageCircleIcon, SmartphoneIcon } from "lucide-react";
import { routes } from "@/config/site";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { formatNumber, getNumberLocale } from "@/lib/format";
import { localize } from "@/lib/localized";
import { getAuth } from "@/lib/auth";
import { getMockAccount } from "@/lib/mock-data/auth";
import { loadMyProfile } from "@/lib/api/me";
import { getSession, usesApi } from "@/lib/api/session";
import { MAX_DEVICES, getMockProfileDevices } from "@/lib/mock-data/devices";
import { getMockGrades, getMockGroups } from "@/lib/mock-data/grades";
import { getMockProfile, mockAccountInfo } from "@/lib/mock-data/profile";
import { emptyProfile, gradeHasGroups } from "@/lib/profile-validation";
import { getGrades, getWhatsappHref } from "@/lib/public-site";
import { getStudiedCourses } from "@/lib/study";
import type { ProfileField } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GradeChoice } from "./grade-choice";
import { MascotCard } from "./mascot-card";
import { LogoutRow } from "./logout-row";
import { ProfileShell, type ProfileRow } from "./profile-shell";

/** ছবি: সর্বোচ্চ কত MB (PF-B07; অস্থায়ী মান, spec-এ [৫]) */
const PHOTO_MAX_MB = 5;

const card = "clay border bg-card";
const rowLink =
  "flex min-h-[54px] w-full items-center gap-3 border-b px-1 text-[15px] font-semibold transition-colors last:border-b-0 hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary";

// D-12 আমার প্রোফাইল (spec 19 আর 11 Dec-এর বদল, canvas 8–11 Dec): student portal-এ (`/dashboard/profile`) আর কোর্স
// না কেনা user-এর জন্য public header-footer-এ (`/profile`, PF-B09) — একই page, শুধু পাশের box আলাদা। ভুল ঠিকানায়
// এলে ঠিকটায় পাঠায়; visitor-কে home-এ। সব লেখা server-এ, click-এর অংশ client (`ProfileShell`)।
export async function ProfilePage({ place }: { place: "portal" | "public" }) {
  const auth = await getAuth();
  if (auth.status === "visitor") redirect(routes.home);
  if (place === "portal" && auth.status !== "student") redirect(routes.accountProfile);
  if (place === "public" && auth.status === "student") redirect(routes.profile);
  // ডিভাইসের "শেষ ব্যবহার" এখনকার সময় থেকে (D-96)
  await connection();

  const rawLocale = await getLocale();
  const locale: Locale = isLocale(rawLocale) ? rawLocale : defaultLocale;
  const t = await getTranslations("Profile");
  const tp = await getTranslations("ProfilePrompt");
  const tm = await getTranslations("Mascot");
  const n = (value: number) => formatNumber(value, locale);

  const whatsappHref = await getWhatsappHref();
  const account = await getMockAccount();
  const record = await getMockProfile();
  const profile = record?.profile ?? { ...emptyProfile, fullName: auth.user.name };
  const info = { ...mockAccountInfo[account?.account ?? "user"] };
  const session = await getSession();
  if (session?.user) info.email = session.user.email;
  const grades = getMockGrades();
  const groups = getMockGroups();
  const grade = grades.find((item) => item.slug === profile.gradeSlug) ?? null;
  const group = groups.find((item) => item.slug === profile.groupSlug) ?? null;
  const showGroup = profile.gradeSlug === null || gradeHasGroups(grades, profile.gradeSlug);

  // ভর্তি হওয়া কোর্স: শুধু চলমান (11 Dec-এর spec); পুরোনো কোর্স "আমার কোর্স"-এর পুরোনো tab-এ
  const courses = await getStudiedCourses();
  const courseNames =
    courses.state === "ok"
      ? courses.data.filter((course) => course.status === "active").map((course) => localize(course.title, locale))
      : [];

  // ৭টা ঘর (বিভাগ নেই এমন শ্রেণিতে ৬টা, PF-B01); কোনটা দেওয়া
  const institutionKind = grade?.institution ?? "any";
  const fieldRows: { field: ProfileField; label: string; value: string | null }[] = [
    { field: "fullName", label: tp("fullName"), value: profile.fullName },
    { field: "mobile", label: tp("mobile"), value: profile.mobile },
    { field: "guardianMobile", label: tp("guardianMobile"), value: profile.guardianMobile },
    { field: "address", label: tp("address"), value: profile.address },
    { field: "gradeSlug", label: tp("grade"), value: grade && localize(grade.name, locale) },
    ...(showGroup ? [{ field: "groupSlug" as const, label: tp("group"), value: group && localize(group.name, locale) }] : []),
    { field: "institutionName", label: tp(`institution.${institutionKind}`), value: profile.institutionName },
  ];
  // শিক্ষার্থীর তথ্য রাখার API এখনো শুধু শ্রেণির জন্য (D-321): নাম আসে Google থেকে, বাকি ঘর, ছবি বদলানো আর Student ID দেখানো হয় না
  const canEdit = !usesApi();
  const given = fieldRows.filter((row) => row.value).length;
  const total = fieldRows.length;

  const rows: ProfileRow[] = [
    ...fieldRows.filter((row) => canEdit || row.field === "fullName").map((row) => ({
      key: row.field,
      label: row.label,
      values: row.value ? [row.value] : [],
      addLabel: t("info.addLabel", { field: row.label }),
    })),
    // Staff শিক্ষার্থী না, তাই শ্রেণি নেই
    ...(usesApi() && !session?.user?.staff ? [await gradeRow(locale)] : []),
    {
      key: "courses",
      label: courseNames.length > 0 ? t("info.courses", { count: n(courseNames.length) }) : t("info.coursesNone"),
      values: courseNames,
      empty: t("info.noCourses"),
    },
  ];

  // ---------- পাশের box: student-এর ডিভাইস, user-এর "এখনো কোনো কোর্স নেই" ----------
  let side: React.ReactNode;
  if (place === "portal") {
    const { devices, changes } = await getMockProfileDevices(locale);
    side = (
      <section aria-labelledby="profile-devices" className={cn(card, "p-5")}>
        <h2 id="profile-devices" className="text-xl font-bold">
          {t("devices.title")}
        </h2>
        <ul className="mt-2">
          {devices.map((device) => {
            const Icon = device.kind === "phone" ? SmartphoneIcon : LaptopIcon;
            return (
              <li key={device.id} className="flex items-start gap-3 border-b py-3 last:border-b-0">
                <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="font-semibold">{device.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {device.current ? t("devices.current") : t("devices.lastUsed", { time: device.lastUsed })}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        {changes && (
          <p className="mt-1 text-sm text-muted-foreground">
            {changes.left > 0
              ? t("devices.rule", { max: n(MAX_DEVICES), left: n(changes.left), limit: n(changes.limit) })
              : t("devices.ruleNone", { max: n(MAX_DEVICES) })}
          </p>
        )}
      </section>
    );
  } else {
    side = (
      <section aria-labelledby="profile-no-course" className={cn(card, "flex flex-col items-start gap-2 p-5")}>
        <BookOpenIcon aria-hidden="true" className="size-6 text-primary" />
        <h2 id="profile-no-course" className="text-xl font-bold">
          {t("noCourse.title")}
        </h2>
        <p className="text-[15px] text-muted-foreground">{t("noCourse.text")}</p>
        <Link
          href={routes.courses}
          className="mt-1 flex h-11 items-center rounded-full clay-fill bg-primary px-5 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t("noCourse.action")}
        </Link>
      </section>
    );
  }

  // ---------- আমার পেমেন্ট, WhatsApp, লগআউট (PF-B10) ----------
  const chevron = <ChevronRightIcon aria-hidden="true" className="ml-auto size-4 text-muted-foreground" />;
  const links = (
    <nav aria-label={t("links.label")} className={cn(card, "px-4")}>
      <ul>
        <li className="border-b">
          <Link href={routes.payments} className={cn(rowLink, "border-b-0")}>
            <CreditCardIcon aria-hidden="true" className="size-5" />
            {t("links.payments")}
            {chevron}
          </Link>
        </li>
        {whatsappHref && (
          <li className="border-b">
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={cn(rowLink, "border-b-0")}>
              <MessageCircleIcon aria-hidden="true" className="size-5" />
              {t("links.help")}
              <span className="sr-only"> {t("links.newTab")}</span>
              {chevron}
            </a>
          </li>
        )}
        <li>
          <LogoutRow label={t("links.logout")} className={cn(rowLink, "border-b-0")} />
        </li>
      </ul>
    </nav>
  );

  return (
    <ProfileShell
      place={place}
      title={t("title")}
      rows={rows}
      completeness={
        canEdit && given < total
          ? {
              percent: Math.round((given / total) * 100),
              title: t("completeness.title", { total: n(total), given: n(given) }),
              hint: t("completeness.hint", { left: n(total - given) }),
              label: t("completeness.label"),
            }
          : null
      }
      person={{
        userId: auth.user.id,
        name: auth.user.name,
        email: info.email,
        studentId: canEdit ? t("studentId", { id: info.studentId }) : null,
      }}
      canEdit={canEdit}
      form={{
        initial: profile,
        guardianLocked: profile.guardianMobile !== null,
        email: info.email,
        grades: grades.map((item) => ({
          slug: item.slug,
          name: localize(item.name, locale),
          institution: item.institution,
          hasGroups: item.hasGroups,
        })),
        groups: groups.map((item) => ({ slug: item.slug, name: localize(item.name, locale) })),
        whatsappHref,
      }}
      labels={{
        infoTitle: t("info.title"),
        edit: t("info.edit"),
        editLabel: t("info.editLabel"),
        notGiven: t("info.notGiven"),
        add: t("info.add"),
        saved: t("form.saved"),
        back: t("form.back"),
        photo: {
          change: t("photo.change"),
          title: t("photo.title"),
          close: t("photo.close"),
          small: t("photo.small"),
          large: t("photo.large"),
          zoom: t("photo.zoom"),
          move: t("photo.move"),
          choose: t("photo.choose"),
          chooseFirst: t("photo.chooseFirst"),
          google: t("photo.google"),
          rule: t("photo.rule", { mb: n(PHOTO_MAX_MB) }),
          cancel: t("photo.cancel"),
          save: t("photo.save"),
          errors: {
            type: t("photo.errorType"),
            size: t("photo.errorSize", { mb: n(PHOTO_MAX_MB) }),
            read: t("photo.errorRead"),
            save: t("photo.errorSave"),
          },
        },
        form: {
          title: t("form.title"),
          summary: t("form.summary"),
          summaryCount: t.raw("form.summaryCount") as string,
          numberLocale: getNumberLocale(locale),
          fullName: tp("fullName"),
          fullNamePlaceholder: tp("fullNamePlaceholder"),
          mobile: tp("mobile"),
          guardianMobile: tp("guardianMobile"),
          mobilePlaceholder: tp("mobilePlaceholder"),
          address: tp("address"),
          addressPlaceholder: tp("addressPlaceholder"),
          grade: tp("grade"),
          group: tp("group"),
          institution: {
            school: tp("institution.school"),
            college: tp("institution.college"),
            any: tp("institution.any"),
          },
          institutionPlaceholder: {
            school: tp("institutionPlaceholder.school"),
            college: tp("institutionPlaceholder.college"),
            any: tp("institutionPlaceholder.any"),
          },
          guardianLocked: t("form.guardianLocked"),
          whatsapp: t("form.whatsapp"),
          gradeHint: t("form.gradeHint"),
          gmail: t("form.gmail"),
          gmailHint: t("form.gmailHint"),
          cancel: t("form.cancel"),
          save: t("form.save"),
          saving: t("form.saving"),
          saveFailed: t("form.saveFailed"),
          newTab: t("links.newTab"),
          errors: {
            mobile: tp("errors.mobile"),
            nameShort: tp("errors.nameShort"),
            addressShort: tp("errors.addressShort"),
            sameMobile: tp("errors.sameMobile"),
          },
          leave: {
            title: t("leave.title"),
            text: t("leave.text"),
            stay: t("leave.stay"),
            go: t("leave.go"),
          },
        },
        photoMaxBytes: PHOTO_MAX_MB * 1024 * 1024,
      }}
      mascot={
        <MascotCard
          initial={auth.user.mascot}
          viaApi={usesApi()}
          labels={{ title: tm("title"), hint: tm("hint"), names: { boy: tm("boy"), girl: tm("girl") }, saved: tm("saved"), failed: tm("failed") }}
        />
      }
      side={side}
      links={links}
    />
  );
}

/** "শ্রেণি" ঘর (D-321)। এখন site-এ লুকানো এমন শ্রেণি আগে বেছে থাকলে সেটাও থাকে, নাহলে মনে হতো কিছু বাছা নেই। */
async function gradeRow(locale: Locale): Promise<ProfileRow> {
  const [t, tp, tm, mine, grades] = await Promise.all([
    getTranslations("Profile"),
    getTranslations("ProfilePrompt"),
    getTranslations("Mascot"),
    loadMyProfile(),
    getGrades(),
  ]);
  const row = { key: "gradeSlug" as const, label: tp("grade"), values: [] };
  if (mine.state !== "ok" || !grades) return { ...row, choice: <span className="text-muted-foreground">{t("info.gradeFailed")}</span> };
  const chosen = mine.data.grade;
  const shown = chosen && !grades.some(({ id }) => id === chosen.id) ? [...grades, chosen] : grades;
  return {
    ...row,
    choice: (
      <GradeChoice
        grades={shown.map(({ id, name }) => ({ slug: id, name: localize(name, locale) }))}
        initial={chosen?.id ?? null}
        labels={{ grade: tp("grade"), saved: tm("saved"), failed: tm("failed") }}
      />
    ),
  };
}
