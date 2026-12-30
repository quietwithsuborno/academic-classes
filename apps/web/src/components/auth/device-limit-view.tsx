"use client";

import { useEffect, useRef } from "react";
import { Dialog } from "radix-ui";
import { InfoIcon, LaptopIcon, LoaderCircleIcon, SmartphoneIcon } from "lucide-react";
import { SocialIcon } from "@/components/layout/social-icon";
import type { DeviceKind, DeviceLimitPrompt } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A-05-এর স্থির লেখা (server-এ চালু ভাষায়, D-32); device আর বাকির লেখা আসে `prompt`-এ */
export type DeviceLimitLabels = {
  description: string;
  deviceList: string;
  logout: string;
  whatsapp: string;
};

const deviceIcons: Record<DeviceKind, typeof SmartphoneIcon> = {
  phone: SmartphoneIcon,
  laptop: LaptopIcon,
};

// A-05 তৃতীয় device-এ login (spec 5.6, wireframe 03/04): login popup-এর ভেতরে, Google-এর পরে login-এর
// জায়গায় আসে (A-B17)। একটাই popup (A-B24): বাকি থাকলে "লগআউট করো" চাপা যায়; বাকি ০ হলে দুটোই ধূসর,
// বাকির লাইনের লেখা বদলায়। নিচে সবসময় WhatsApp (D-130: brand pink)। × আছে login popup-এর নিজের।
export function DeviceLimitView({
  labels,
  whatsappHref,
  prompt,
  pendingDeviceId,
  onLogoutDevice,
}: {
  labels: DeviceLimitLabels;
  whatsappHref: string | null;
  prompt: DeviceLimitPrompt;
  /** যে device-এর "লগআউট করো" চাপা হয়েছে (চলার সময় spinner, বাকি button বন্ধ) */
  pendingDeviceId: string | null;
  onLogoutDevice: (deviceId: string) => void;
}) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const exhausted = prompt.changesLeft <= 0;
  const busy = pendingDeviceId !== null;

  // Login-এর view থেকে বদলে এলে আগের focus (Google button) আর থাকে না: শিরোনামে focus, যাতে screen reader
  // নতুন অবস্থা পড়ে আর Tab-এ × বা প্রথম "লগআউট করো"-তে যাওয়া যায়
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  return (
    <>
      <div className="flex flex-col gap-1.5 pr-12">
        <Dialog.Title ref={titleRef} tabIndex={-1} className="text-[22px] leading-[1.35] font-bold outline-none">
          {prompt.title}
        </Dialog.Title>
        <Dialog.Description className="text-[15px] leading-[1.55] text-muted-foreground">
          {labels.description}
        </Dialog.Description>
      </div>

      {/* বাকির লাইন (A-B22/A-B24) */}
      <p className="flex items-center gap-2 rounded-lg border border-dashed border-primary/50 bg-secondary/60 px-3 py-2.5 text-sm leading-normal font-semibold text-foreground">
        <InfoIcon aria-hidden="true" className="size-[18px] shrink-0 text-primary" strokeWidth={2} />
        {prompt.changesText}
      </p>

      <ul aria-label={labels.deviceList} className="flex flex-col gap-2.5">
        {prompt.devices.map((device) => {
          const Icon = deviceIcons[device.kind];
          const pending = pendingDeviceId === device.id;
          return (
            <li
              key={device.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border-[1.5px] border-input p-3.5 dark:border-border"
            >
              <span className="flex size-[46px] shrink-0 items-center justify-center rounded-lg bg-muted">
                <Icon aria-hidden="true" className="size-[26px]" strokeWidth={1.7} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-base font-semibold">{device.name}</span>
                <span className="text-[13px] text-muted-foreground">{device.lastUsed}</span>
              </span>
              {/* Phone-এ নিচে পুরো চওড়া, sm থেকে পাশে (A-B18) */}
              <button
                type="button"
                aria-label={device.logoutLabel}
                aria-busy={pending}
                disabled={exhausted || busy}
                onClick={() => onLogoutDevice(device.id)}
                className={cn(
                  "flex h-11 w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-foreground/80 bg-card px-3 text-sm font-semibold transition-colors sm:w-auto sm:flex-none sm:px-4 sm:text-[15px]",
                  "hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                  // বাকি ০: ধূসর, চাপা যায় না (A-B24)। চলার সময় অন্য button শুধু বন্ধ, রং বদলায় না।
                  exhausted
                    ? "disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground"
                    : "disabled:cursor-wait disabled:hover:border-foreground/80 disabled:hover:text-foreground"
                )}
              >
                {pending && (
                  <LoaderCircleIcon aria-hidden="true" className="size-[18px] animate-spin motion-reduce:animate-none!" />
                )}
                {labels.logout}
              </button>
            </li>
          );
        })}
      </ul>

      {whatsappHref && (
        <div className="flex flex-col gap-2 border-t pt-3.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-[50px] items-center justify-center gap-2.5 rounded-full clay-fill bg-primary text-base font-semibold text-primary-foreground transition-colors hover:bg-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:hover:bg-primary/90"
          >
            <SocialIcon name="whatsapp" tone="current" className="size-[22px]" />
            {labels.whatsapp}
          </a>
        </div>
      )}
    </>
  );
}
