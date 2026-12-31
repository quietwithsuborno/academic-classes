"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import Autoplay from "embla-carousel-autoplay";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  useCarousel,
  type CarouselApi,
} from "@/components/ui/carousel";
import type { Banner } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  banners: Banner[];
  labels: { region: string; prev: string; next: string };
  /** ছবির অনুপাত: home-এর hero 16:9 ("video"), course list 16:7 ("wide", L-B12) */
  aspect?: "video" | "wide";
  /** Banner-এর পেছনে হেলানো pink কার্ড (শুধু home-এর hero, D-61) */
  decorated?: boolean;
  /** next/image-এর sizes: কোন screen-এ ছবি কত চওড়া দেখায় */
  sizes?: string;
};

// Banner slider (Spec section 2): প্রায় ৫ সেকেন্ড পর পর নিজে ঘোরে, শেষে গিয়ে আবার প্রথমে (loop)।
// Desktop-এ আগে/পরে button; mobile-এ আঙুল দিয়ে টানা (swipe)। নিচে বিন্দু।
export function BannerSlider({
  banners,
  labels,
  aspect = "video",
  decorated = false,
  sizes = "100vw",
}: Props) {
  // Plugin একবারই বানানো হয়। useRef না নিয়ে useState: render-এর সময় ref.current
  // পড়লে নতুন react-hooks lint rule আপত্তি করে।
  const [autoplay] = React.useState(() =>
    Autoplay({
      delay: 5000,
      stopOnInteraction: false, // user টানলেও পরে আবার নিজে ঘোরা শুরু করে
      stopOnMouseEnter: true, //   mouse রাখলে থামে, পড়ার সময় পাওয়া যায়
      // Phone/computer-এ "Reduce motion" চালু থাকলে নিজে ঘোরা বন্ধ
      breakpoints: { "(prefers-reduced-motion: reduce)": { active: false } },
    })
  );
  const [api, setApi] = React.useState<CarouselApi>();

  // কোন banner এখন দেখাচ্ছে: embla থেকে সরাসরি পড়া (carousel.tsx-এর মতো একই pattern)
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      if (!api) return () => {};
      api.on("select", onChange);
      api.on("reInit", onChange);
      return () => {
        api.off("select", onChange);
        api.off("reInit", onChange);
      };
    },
    [api]
  );
  const selected = React.useSyncExternalStore(
    subscribe,
    () => api?.selectedScrollSnap() ?? 0,
    () => 0
  );

  if (banners.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {/* Banner-এর পেছনে একটু হেলানো হালকা pink কার্ড (D-61), tablet থেকে।
          স্থির: banner বদলালেও নড়ে না, শুধু ফ্রেমের মতো। বিন্দুর পেছনে যায় না,
          কারণ এটা শুধু Carousel-এর wrapper-এ। */}
      <div className="relative">
        {decorated && (
          <div
            aria-hidden="true"
            className="absolute -inset-3 hidden -rotate-2 rounded-[44px] bg-primary/12 md:block dark:bg-primary/15"
          />
        )}
        <Carousel
          opts={{ loop: true }}
          plugins={[autoplay]}
          setApi={setApi}
          aria-label={labels.region}
          className="relative overflow-hidden rounded-[26px] shadow-[0_22px_36px_-20px_rgb(150_20_90/0.55)] lg:rounded-[34px]"
        >
          <CarouselContent>
            {banners.map((banner, index) => (
              <CarouselItem key={banner.id}>
                <BannerImage banner={banner} isFirst={index === 0} aspect={aspect} sizes={sizes} />
              </CarouselItem>
            ))}
          </CarouselContent>
          {banners.length > 1 && <BannerArrows labels={labels} />}
        </Carousel>
      </div>

      {/* বিন্দু: শুধু দেখানোর জন্য (wireframe-এ aria-hidden) */}
      {banners.length > 1 && (
        <div className="flex justify-center gap-2" aria-hidden="true">
          {banners.map((banner, index) => (
            <span
              key={banner.id}
              className={cn(
                // চওড়া হঠাৎ বদলায়, শুধু রং ধীরে (D-39: width animate না)
                "h-[7px] rounded-full transition-colors motion-reduce:transition-none",
                index === selected ? "w-[22px] bg-primary" : "w-[7px] bg-foreground/25"
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function BannerImage({
  banner,
  isFirst,
  aspect,
  sizes,
}: {
  banner: Banner;
  isFirst: boolean;
  aspect: "video" | "wide";
  sizes: string;
}) {
  const image = (
    <div
      className={cn(
        "relative w-full bg-muted",
        aspect === "wide" ? "aspect-[16/7]" : "aspect-video"
      )}
    >
      <Image
        src={banner.imageUrl}
        alt={banner.alt}
        fill
        sizes={sizes}
        // প্রথম banner page খোলার সাথে সাথে দেখা যায়, তাই আগে load হয়
        loading={isFirst ? "eager" : "lazy"}
        fetchPriority={isFirst ? "high" : "auto"}
        className="object-cover"
      />
    </div>
  );

  if (!banner.href) return image;
  return (
    <Link href={banner.href} className="block">
      {image}
    </Link>
  );
}

// নিজের arrow button: shadcn-এর CarouselPrevious/Next banner-এর বাইরে বসে
// আর 32px ছোট; আমাদের দরকার banner-এর ভেতরে, 44px (B-07), শুধু desktop-এ।
function BannerArrows({ labels }: { labels: Props["labels"] }) {
  const { scrollPrev, scrollNext } = useCarousel();
  const arrowClass =
    "absolute top-1/2 hidden size-11 -translate-y-1/2 rounded-full bg-card shadow-md lg:inline-flex";

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-label={labels.prev}
        onClick={scrollPrev}
        className={cn(arrowClass, "left-3.5")}
      >
        <ChevronLeftIcon className="size-5" />
      </Button>
      <Button
        type="button"
        variant="outline"
        aria-label={labels.next}
        onClick={scrollNext}
        className={cn(arrowClass, "right-3.5")}
      >
        <ChevronRightIcon className="size-5" />
      </Button>
    </>
  );
}
