import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";

// 404-এর লেখা আর দুটো পথ (home, কোর্সসমূহ)। Public page-এর ভেতরে (`(public)/not-found.tsx`, header-সহ)
// আর অচেনা URL-এ (root `not-found.tsx`) একই লেখা (D-134)।
export async function NotFoundView() {
  const t = await getTranslations("NotFound");

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-page flex-col items-center justify-center gap-4 px-4 py-16 text-center lg:px-6">
      <p className="text-5xl font-bold text-primary">404</p>
      <h1 className="text-[22px] font-bold lg:text-[30px]">{t("title")}</h1>
      <p className="max-w-md text-muted-foreground">{t("description")}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        <Button asChild className="h-11 px-5 text-base font-semibold">
          <Link href={routes.home}>{t("home")}</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 px-5 text-base font-semibold">
          <Link href={routes.courses}>{t("courses")}</Link>
        </Button>
      </div>
    </main>
  );
}
