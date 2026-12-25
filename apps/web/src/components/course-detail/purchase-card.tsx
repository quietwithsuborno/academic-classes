import Image from "next/image";
import { CheckIcon, StarIcon, UsersIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { BannerVideo } from "./banner-video";
import { PurchaseActions, type PurchaseActionsData } from "./purchase-actions";
import { PurchaseCardWatch } from "./course-purchase-state";

/** কেনার card-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export type PurchaseCardData = {
  title: string;
  bannerUrl: string;
  /** ব্যানারের overview ভিডিও (C-B12); link না থাকলে null — তখন শুধু ছবি */
  overviewVideo: { videoId: string; title: string; playLabel: string } | null;
  /** এটা আর badge: Admin বন্ধ রাখলে null (D-91) */
  gradeName: string | null;
  isFree: boolean;
  badgeText: string | null;
  /** রেকর্ডেড না লাইভ: টাকা দেওয়ার আগে জানা দরকার, তাই বন্ধ করা যায় না (D-292); সিলেবাস আনা না গেলে null */
  deliveryText: string | null;
  /** রিভিউ না থাকলে null: রেটিং দেখায় না (3.3 #2) */
  rating: { value: string; count: string; label: string } | null;
  priceText: string;
  /** কেনার পরে কতদিন দেখা যাবে; client না জানানো পর্যন্ত null (OI-01) */
  accessText: string | null;
  /** Admin-এর setting বন্ধ থাকলে null (UI-23, D-31) */
  enrolledText: string | null;
  featuresTitle: string;
  features: string[];
  /** নিচের button-এর অংশ, অবস্থা অনুযায়ী (পেইড / ফ্রি / পেমেন্ট যাচাই বাকি / enrolled — P3-8) */
  actions: PurchaseActionsData;
  labels: { region: string };
};

// Desktop-এ সাধারণ ছায়া; card আটকে থাকলে (sticky মোড়কে data-stuck, D-85) ছায়ার সাথে পাতলা pink রেখা
// আর নিচে নরম pink আভা।
const cardShadow =
  "lg:[box-shadow:0_8px_24px_rgb(0_0_0/0.10)] lg:transition-shadow lg:duration-300 motion-reduce:transition-none " +
  "lg:group-data-[stuck=true]/sticky:[box-shadow:0_8px_24px_rgb(0_0_0/0.10),0_0_0_1px_color-mix(in_srgb,var(--primary)_35%,transparent),0_18px_40px_-10px_color-mix(in_srgb,var(--primary)_50%,transparent)]";


// কেনার card (C-B19, 3.3 #2; wireframe 01 desktop ডানে, 05 mobile উপরে)।
// Mobile-এ নাম (h1) card-এর ভেতরে সবার উপরে, desktop-এ নাম বাম কলামে, তাই এখানে h1 শুধু lg-এর নিচে।
// নিচের button অবস্থা অনুযায়ী (P3-8, spec 3.4) — `PurchaseActions`।
// ভিডিও (P3-7): ব্যানারে overview (জায়গাতেই চলে), "কীভাবে কিনবেন?" popup-এ (`VideoDialogProvider` page-এ)।
export function PurchaseCard({ data, className }: { data: PurchaseCardData; className?: string }) {
  // ছবি server-এ তৈরি, ভিডিও থাকলে client-এর `BannerVideo`-তে children হিসেবে যায়
  // ছবি না থাকলে (শুধু admin-এর "যেমন দেখাবে"-তে হতে পারে) ফাঁকা ধূসর জায়গা
  const banner = data.bannerUrl && (
    <Image
      src={data.bannerUrl}
      alt=""
      fill
      loading="eager"
      fetchPriority="high"
      sizes="(min-width: 1024px) 380px, 100vw"
      className="object-cover"
    />
  );

  return (
    <aside
      aria-label={data.labels.region}
      className={cn(
        "overflow-hidden rounded-[10px] border bg-card text-card-foreground",
        cardShadow,
        className
      )}
    >
      <div className="flex flex-col gap-3 p-4 lg:gap-0 lg:p-0">
        <h1 className="text-2xl leading-[1.3] font-bold lg:hidden">{data.title}</h1>

        {/* নিচু desktop screen-এ (উচ্চতা < ৮৩০px; CSS media query, JavaScript না — D-89, D-97)
            ব্যানার ২১:৯, "কোর্সে যা থাকছে" লুকানো, padding কম */}
        {/* ব্যানার (১৬:৯); overview ভিডিও থাকলে এটাই thumbnail, মাঝে play icon (C-B12, P3-7) */}
        <div className="relative aspect-video overflow-hidden rounded-[10px] bg-muted lg:rounded-none lg:border-b lg:[@media(max-height:829px)]:aspect-[21/9]">
          {data.overviewVideo ? (
            <BannerVideo
              videoId={data.overviewVideo.videoId}
              title={data.overviewVideo.title}
              playLabel={data.overviewVideo.playLabel}
            >
              {banner}
            </BannerVideo>
          ) : (
            banner
          )}
        </div>

        <div className="flex flex-col gap-3 lg:p-5 lg:[@media(max-height:829px)]:gap-2.5 lg:[@media(max-height:829px)]:p-4">
          {/* Tag-এর সারি: শ্রেণি, Paid/Free, রেকর্ডেড/লাইভ; ডানে রেটিং (চাপলে রিভিউতে, P3-2)।
              প্রতিটা Admin বন্ধ রাখতে পারেন (D-91); সব বন্ধ হলে সারিটাই নেই। */}
          {(data.gradeName || data.badgeText || data.deliveryText || data.rating) && (
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
            {data.gradeName && (
              <span className="rounded bg-secondary px-2 py-px text-[13px] whitespace-nowrap text-secondary-foreground">
                {data.gradeName}
              </span>
            )}
            {data.badgeText && (
              <span
                className={cn(
                  "rounded-full px-2 py-px text-[13px] font-semibold whitespace-nowrap",
                  data.isFree ? "bg-success text-success-foreground" : "bg-primary text-primary-foreground"
                )}
              >
                {data.badgeText}
              </span>
            )}
            {data.deliveryText && (
              <span className="rounded bg-muted px-2 py-px text-[13px] whitespace-nowrap text-muted-foreground">
                {data.deliveryText}
              </span>
            )}
            {data.rating && (
              <a
                href="#reviews"
                aria-label={data.rating.label}
                className="ms-auto flex min-h-8 items-center gap-1 rounded text-sm font-semibold whitespace-nowrap hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <StarIcon aria-hidden="true" className="size-4 fill-amber-400 text-amber-400" />
                {data.rating.value}
                <span className="font-normal text-muted-foreground">({data.rating.count})</span>
              </a>
            )}
          </div>
          )}

          {/* দাম আর এনরোল্ড এক সারিতে */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span
              className={cn(
                "text-[28px] leading-tight font-bold lg:text-[32px]",
                data.isFree && "text-success"
              )}
            >
              {data.priceText}
            </span>
            {data.enrolledText && (
              <span className="flex items-center gap-1.5 text-[15px] font-semibold text-muted-foreground">
                <UsersIcon aria-hidden="true" className="size-[18px]" />
                {data.enrolledText}
              </span>
            )}
          </div>

          {data.accessText && <p className="text-[15px] text-muted-foreground">{data.accessText}</p>}

          {/* কোর্সে যা থাকছে (C-B11): ফাঁকা হলে পুরো অংশ লুকানো */}
          {data.features.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-3 lg:gap-2.5 lg:pt-3.5 lg:[@media(max-height:829px)]:hidden">
              <h2 className="text-[17px] font-bold">{data.featuresTitle}</h2>
              <ul className="flex flex-col gap-2 lg:gap-2.5">
                {data.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-[15px] leading-normal">
                    <CheckIcon
                      aria-hidden="true"
                      className="mt-0.5 size-[18px] shrink-0 text-primary"
                      strokeWidth={2.5}
                    />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Button (C-B06, C-B07, spec 3.4) */}
          <PurchaseActions data={data.actions} />
        </div>
      </div>
      {/* Card-এর শেষ: এটা পার হলে mobile-এর ভাসমান button ওঠে (C-B04, P3-8) */}
      <PurchaseCardWatch />
    </aside>
  );
}
