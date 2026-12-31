import type { ReactNode } from "react";
import { LockIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { StaffPageTabs } from "@/components/staff/staff-page-tabs";
import { routes } from "@/config/site";
import { requireSuperAdmin } from "@/lib/api/staff";
import { AddMemberButton } from "./add-member";

/** G-28 আর G-30-এর উপরের অংশ: নাম, কে দেখেন, নতুন staff-এর বোতাম, আর দুটো tab। `tools`: tab-এর সারিতে ডানে ওই page-এর খোঁজ। */
export async function MembersPage({
  current,
  tools,
  children,
}: {
  current: typeof routes.staffMembers | typeof routes.staffHistory;
  tools?: ReactNode;
  children: ReactNode;
}) {
  const { id } = await requireSuperAdmin();
  const t = await getTranslations("MemberAdmin");
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <LockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("whoSees")}
        </p>
        <div className="ml-auto">
          <AddMemberButton ownId={id} />
        </div>
      </div>
      <StaffPageTabs
        label={t("parts")}
        current={current}
        tabs={[
          { href: routes.staffMembers, label: t("everyone") },
          { href: routes.staffHistory, label: t("history") },
        ]}
      >
        {tools}
      </StaffPageTabs>
      {children}
    </div>
  );
}
