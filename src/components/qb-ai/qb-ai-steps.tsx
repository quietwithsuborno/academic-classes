import { CheckIcon, LoaderCircleIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Q-06-এর ধাপের সারি (spec §৮: পাতা দিন → AI পড়ছে → দেখে ঠিক করুন → সেভ; Excel-এ তিন ধাপ)।
// শেষ হওয়া ধাপে টিক (ছোট "pop"), চলতি ধাপ ঘোরে যখন কাজ চলছে (`running`), মাঝের দাগ বাঁ থেকে ভরে।
// নড়াচড়া শুধু transform (D-39), motion কমানো থাকলে নেই। Server component: লেখা props-এ।
export function QbAiSteps({
  steps,
  current,
  running = false,
  label,
  doneText,
  nowText,
  digits,
  className,
}: {
  steps: string[];
  /** চলতি ধাপ (০ থেকে); সব শেষ হলে `steps.length` */
  current: number;
  /** চলতি ধাপে কাজ চলছে (AI পড়ছে) → ঘোরা চিহ্ন */
  running?: boolean;
  label: string;
  /** পড়ার জন্য: "শেষ", "এখন" */
  doneText: string;
  nowText: string;
  /** ০–৯ (ভাষা অনুযায়ী অঙ্ক) */
  digits: string;
  className?: string;
}) {
  return (
    <ol aria-label={label} className={cn("flex flex-wrap items-center gap-x-2 gap-y-2 text-sm", className)}>
      {steps.map((step, index) => {
        const done = index < current;
        const now = index === current;
        return (
          <li key={step} aria-current={now ? "step" : undefined} className="flex items-center gap-2">
            {index > 0 && (
              <span aria-hidden="true" className="relative hidden h-0.5 w-6 overflow-hidden rounded-full bg-border sm:block lg:w-10">
                {(done || now) && <span className="qb-ai-fill absolute inset-0 origin-left bg-primary" />}
              </span>
            )}
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-[13px] font-bold",
                done && "border-primary bg-primary text-primary-foreground",
                now && "border-primary text-primary",
                !done && !now && "text-muted-foreground"
              )}
            >
              {done ? (
                <CheckIcon aria-hidden="true" className="qb-ai-pop size-4" />
              ) : now && running ? (
                <LoaderCircleIcon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <span aria-hidden="true">{String(index + 1).replace(/\d/g, (digit) => digits[Number(digit)] ?? digit)}</span>
              )}
            </span>
            <span className={cn("font-semibold", !done && !now && "text-muted-foreground")}>
              {step}
              {(done || now) && <span className="sr-only"> ({done ? doneText : nowText})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
