import { CloudOffIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { filledButton } from "@/components/common/buttons";
import { EmptyState } from "@/components/common/empty-state";
import { RetryButton } from "@/components/ebook/retry-button";
import { cn } from "@/lib/utils";

/** Admin-এর page-এর মূল তথ্য আনা যায়নি (`common/load-failed`-এর মতো, "করুন" রূপে) */
export async function StaffLoadFailed() {
  const t = await getTranslations("CourseAdmin");
  return (
    <EmptyState
      icon={<CloudOffIcon aria-hidden="true" />}
      title={t("loadFailedTitle")}
      action={<RetryButton className={cn(filledButton, "px-5")}>{t("retry")}</RetryButton>}
    >
      {t("loadFailedText")}
    </EmptyState>
  );
}
