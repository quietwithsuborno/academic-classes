import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CartList } from "@/components/purchase/cart-list";
import { getPurchaseContext } from "@/components/purchase/purchase-context";
import { PurchaseLoginGate, PurchaseSteps, purchaseMain } from "@/components/purchase/purchase-parts";
import { LoadFailed } from "@/components/common/load-failed";
import { getGradeName, getGradeNames } from "@/components/course/course-card-data";
import { routes, siteConfig } from "@/config/site";
import { formatNumber } from "@/lib/format";
import { localize } from "@/lib/localized";
import type { Course } from "@/lib/types";
import { getAuth } from "@/lib/auth";
import { buyable, cartTotal, getCart } from "@/lib/buying";
import { getGrades } from "@/lib/public-site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Purchase");
  return { title: `${t("cart.title")} | ${siteConfig.name}` };
}

// Login-এর অবস্থা আর কার্ট cookie থেকে, তাই blocking
export const instant = false;

// C-01 কার্ট (PU-B01–B04): login না থাকলে আগে login; কোর্সের তালিকা, "সরাও"/"ফিরিয়ে আনো", ডানে হিসাব
// (phone-এ নিচের বার)। দাম বদলালে বা কোর্স বন্ধ হলে লাইনেই লেখা।
export default async function CartPage() {
  const { t, locale, price, stepLabels, howToBuy, withVideo } = await getPurchaseContext();
  const auth = await getAuth();
  if (auth.status === "visitor") {
    return <PurchaseLoginGate title={t("loginTitle")} text={t("loginText")} login={t("login")} />;
  }

  const [cart, grades] = await Promise.all([getCart(), getGrades()]);
  if (cart.state !== "ok") {
    return (
      <main className={purchaseMain}>
        <LoadFailed />
      </main>
    );
  }
  const { lines, buyingOpen } = cart.data;
  const gradeNames = getGradeNames(grades ?? [], locale);
  const available = buyable(lines);
  const count = formatNumber(available.length, locale);
  /** "এসএসসি · ৪২টি লেকচার"; লেকচারের সংখ্যা জানা না থাকলে শুধু শ্রেণি */
  const metaOf = (course: Course) => {
    const grade = getGradeName(course, gradeNames, locale) ?? "";
    if (course.lectureCount === 0) return grade;
    return t("cart.meta", { grade, count: formatNumber(course.lectureCount, locale), n: course.lectureCount });
  };

  return withVideo(
    <main className={purchaseMain}>
      {lines.length > 0 && <PurchaseSteps current={1} labels={stepLabels} />}
      <h1 className="mb-4 text-[22px] font-bold lg:mb-5 lg:text-[30px]">
        {t("cart.title")}
        {/* Phone-এ পাশের হিসাব নেই, তাই শিরোনামেই কয়টা কোর্স (wireframe 02) */}
        {available.length > 0 && <span className="lg:hidden"> · {t("cart.count", { count, n: available.length })}</span>}
      </h1>
      <CartList
        lines={lines.map((line) => {
          const title = localize(line.title, locale);
          const { course } = line;
          return {
            id: line.courseId,
            slug: line.slug,
            title,
            href: routes.courseDetail(line.slug),
            meta: course ? metaOf(course) : "",
            imageUrl: course?.imageUrl ?? null,
            priceText: line.price === null ? null : price(line.price),
            changedText: line.previousPrice === null ? null : t("cart.changed", { price: price(line.previousPrice) }),
            available: line.price !== null,
            removeLabel: t("cart.removeLabel", { title }),
            removedText: t("cart.removed", { title }),
          };
        })}
        summary={{ countText: t("cart.count", { count, n: available.length }), totalText: price(cartTotal(lines)) }}
        checkoutHref={routes.checkout}
        canCheckout={buyingOpen && available.length > 0}
        closedText={buyingOpen ? null : t("cart.closed")}
        howToBuy={howToBuy}
        labels={{
          remove: t("cart.remove"),
          undo: t("cart.undo"),
          unavailable: t("cart.unavailable"),
          unavailableNote: t("cart.unavailableNote"),
          summary: t("cart.summary"),
          total: t("total"),
          checkout: t("cart.checkout"),
          more: t("cart.more"),
          moreHref: routes.courses,
          emptyTitle: t("cart.emptyTitle"),
          emptyText: t("cart.emptyText"),
          browse: t("cart.browse"),
        }}
      />
    </main>
  );
}
