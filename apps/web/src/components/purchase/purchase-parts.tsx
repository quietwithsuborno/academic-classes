import type { ReactNode } from "react";
import Image from "next/image";
import { CheckIcon, LogInIcon } from "lucide-react";
import { LoginButton } from "@/components/auth/login-dialog";
import { cn } from "@/lib/utils";
import { filledButtonLg, focusRing } from "@/components/common/buttons";

// C-01–C-04-এর সাধারণ অংশ (server): উপরের ধাপ, কোর্সের ছবি, page-এর কাঠামো, login না থাকলে কী দেখায়।

export const purchaseMain = "mx-auto w-full max-w-page px-4 pt-5 pb-32 lg:px-6 lg:pt-8 lg:pb-16";
export const purchaseCard = "rounded-[10px] border bg-card";
// button আর focusRing এখন common/buttons-এ (D-225); পুরোনো import ভাঙবে না বলে focusRing এখান থেকেও পাওয়া যায়
export { focusRing };
export const textLink = cn("font-semibold underline underline-offset-4 hover:text-primary", focusRing);

/** উপরের ধাপ (PU-B01): ১ কার্ট, ২ পেমেন্ট, ৩ শেষ; আগের ধাপে ✓ (৪ = সব শেষ, সফল পেমেন্ট) */
export function PurchaseSteps({ current, labels }: { current: 1 | 2 | 3 | 4; labels: { label: string; steps: string[] } }) {
  return (
    <ol aria-label={labels.label} className="mb-4 flex items-center gap-2 text-sm lg:mb-5">
      {labels.steps.map((step, index) => {
        const number = index + 1;
        const done = number < current;
        const active = number === current;
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden="true" className="h-px w-6 bg-border md:w-12" />}
            <span
              aria-hidden="true"
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold",
                active && "border-primary bg-primary text-primary-foreground",
                done && "border-primary/40 bg-secondary text-secondary-foreground"
              )}
            >
              {done ? <CheckIcon className="size-4" /> : number}
            </span>
            <span className={cn(active ? "font-bold" : "text-muted-foreground")}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** `eager`: page-এর উপরের প্রথম ছবি (LCP), lazy না করে সাথে সাথে */
export function CourseThumb({ src, className, eager = false }: { src: string; className?: string; eager?: boolean }) {
  return (
    <span className={cn("relative block shrink-0 overflow-hidden rounded-lg bg-muted", className)}>
      <Image src={src} alt="" fill sizes="176px" loading={eager ? "eager" : "lazy"} className="object-cover" />
    </span>
  );
}

/** অর্ডারের কোর্সের ছোট তালিকা আর মোট (C-02, C-03-এর ডানের card) */
export function OrderLines({
  lines,
  totalLabel,
  totalText,
  compact = false,
}: {
  lines: { slug: string; title: string; priceText: string; imageUrl?: string }[];
  totalLabel: string;
  totalText: string;
  compact?: boolean;
}) {
  return (
    <>
      <ul className="divide-y">
        {lines.map((line) => (
          <li key={line.slug} className="flex items-center gap-3 py-3">
            {!compact && line.imageUrl && <CourseThumb src={line.imageUrl} className="h-10 w-16" />}
            <span className="min-w-0 flex-1 text-[15px] font-semibold">{line.title}</span>
            <span className="shrink-0 text-[15px] font-semibold">{line.priceText}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex items-center justify-between border-t pt-4 text-lg font-bold lg:text-xl">
        <span>{totalLabel}</span>
        <span>{totalText}</span>
      </p>
    </>
  );
}

/** Login না থাকলে (PU-B01): আগে login popup, তারপর একই page */
export function PurchaseLoginGate({ title, text, login }: { title: string; text: string; login: string }) {
  return (
    <main className={purchaseMain}>
      <div className={cn(purchaseCard, "mx-auto flex max-w-md flex-col items-center gap-2 p-8 text-center")}>
        <LogInIcon aria-hidden="true" className="size-7 text-primary" />
        <h1 className="text-[22px] font-bold">{title}</h1>
        <p className="text-muted-foreground">{text}</p>
        <LoginButton afterLoginHref={null} className={cn(filledButtonLg, "mt-3 h-12 w-full")}>
          {login}
        </LoginButton>
      </div>
    </main>
  );
}

/** Phone-এ নিচের বার (PU-B01): মোট আর মূল button, footer-এর জায়গায় */
export function MobileBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t bg-background px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgb(0_0_0/0.06)] lg:hidden">
      {children}
    </div>
  );
}
