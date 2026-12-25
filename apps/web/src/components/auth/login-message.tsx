"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { CheckIcon, CopyIcon, ExternalLinkIcon, LockIcon, LogOutIcon, RotateCwIcon, type LucideIcon } from "lucide-react";
import { filledButtonLg, focusRing, outlineButtonLg } from "@/components/common/buttons";
import { SocialIcon } from "@/components/layout/social-icon";
import { cn } from "@/lib/utils";
import { chromeLink, copyPageLink, type InAppBrowser } from "./in-app-browser";

/** Login popup-এর ভেতরের বার্তা (1-8; নকশা: "Login popups" canvas) */
export type LoginMessageKind = "failed" | "suspended" | "deviceRemoved" | "accountChanged" | InAppBrowser;

export type LoginMessageLabels = Record<LoginMessageKind, { title: string; text: string }> & {
  tryAgain: string;
  loginAgain: string;
  whatsapp: string;
  /** "বারবার এমন হলে" আর তার link */
  failedHelp: string;
  /** "তুমি না করে থাকলে" আর তার link */
  removedHelp: string;
  tellUs: string;
  openChrome: string;
  copyLink: string;
  copied: string;
  copyFailed: string;
  safariSteps: { number: string; text: string }[];
};

const icons: Record<LoginMessageKind, LucideIcon> = {
  failed: RotateCwIcon,
  suspended: LockIcon,
  deviceRemoved: LogOutIcon,
  accountChanged: LogOutIcon,
  android: ExternalLinkIcon,
  iphone: ExternalLinkIcon,
};

export function LoginMessage({
  kind,
  labels,
  whatsappHref,
  renderGoogleButton,
}: {
  kind: LoginMessageKind;
  labels: LoginMessageLabels;
  whatsappHref: string | null;
  renderGoogleButton: (text: string) => ReactNode;
}) {
  const Icon = icons[kind];
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Page খুলতেই বা login-এর জায়গায় আসে: শিরোনামে focus, যাতে screen reader বার্তাটা পড়ে (A-05-এর মতো)
  useEffect(() => {
    titleRef.current?.focus();
  }, [kind]);

  const help = (text: string) =>
    whatsappHref && (
      <p className="text-center text-[13px] leading-[1.6] text-muted-foreground">
        {text}{" "}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className={cn("rounded-sm font-medium text-foreground underline underline-offset-2 hover:text-primary", focusRing)}
        >
          {labels.tellUs}
        </a>
      </p>
    );

  return (
    <>
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
          <Icon aria-hidden="true" className="size-[26px]" />
        </span>
        <Dialog.Title
          ref={titleRef}
          tabIndex={-1}
          className="mt-1.5 text-[22px] leading-[1.35] font-bold text-balance outline-none"
        >
          {labels[kind].title}
        </Dialog.Title>
        <Dialog.Description className="text-[15px] leading-[1.6] text-balance text-muted-foreground">
          {labels[kind].text}
        </Dialog.Description>
      </div>

      {kind === "failed" && (
        <>
          {renderGoogleButton(labels.tryAgain)}
          {help(labels.failedHelp)}
        </>
      )}
      {kind === "deviceRemoved" && (
        <>
          {renderGoogleButton(labels.loginAgain)}
          {help(labels.removedHelp)}
        </>
      )}
      {kind === "accountChanged" && renderGoogleButton(labels.loginAgain)}
      {kind === "suspended" && whatsappHref && (
        <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={filledButtonLg}>
          <SocialIcon name="whatsapp" tone="current" className="size-5" />
          {labels.whatsapp}
        </a>
      )}
      {kind === "android" && (
        <>
          <button type="button" onClick={() => window.location.assign(chromeLink())} className={filledButtonLg}>
            <ExternalLinkIcon aria-hidden="true" className="size-5" />
            {labels.openChrome}
          </button>
          <CopyLinkButton labels={labels} className={outlineButtonLg} />
        </>
      )}
      {kind === "iphone" && (
        <>
          <ol className="flex flex-col gap-2.5 rounded-[10px] bg-muted p-3.5">
            {labels.safariSteps.map(({ number, text }) => (
              <li key={number} className="flex items-start gap-3 text-[15px] leading-[1.55]">
                <span className="flex size-[26px] shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-primary">
                  {number}
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
          <CopyLinkButton labels={labels} className={filledButtonLg} />
        </>
      )}
    </>
  );
}

function CopyLinkButton({ labels, className }: { labels: LoginMessageLabels; className: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const Icon = result === "copied" ? CheckIcon : CopyIcon;
  return (
    <button
      type="button"
      onClick={async () => setResult((await copyPageLink()) ? "copied" : "failed")}
      className={cn(className, "whitespace-normal")}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span aria-live="polite">
        {result === "copied" ? labels.copied : result === "failed" ? labels.copyFailed : labels.copyLink}
      </span>
    </button>
  );
}
