import { CloudOffIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { RetryButton } from "@/components/ebook/retry-button";
import { cn } from "@/lib/utils";
import { filledButton } from "./buttons";
import { EmptyState } from "./empty-state";

/** Page-এর মূল তথ্য আনা যায়নি (API বন্ধ বা ধীর): কী হলো, আর "আবার চেষ্টা করো" */
export async function LoadFailed({ className }: { className?: string }) {
  const t = await getTranslations("LoadFailed");
  return (
    <EmptyState
      className={className}
      icon={<CloudOffIcon aria-hidden="true" />}
      title={t("title")}
      action={<RetryButton className={cn(filledButton, "px-5")}>{t("retry")}</RetryButton>}
    >
      {t("text")}
    </EmptyState>
  );
}
