import { CheckIcon } from "lucide-react";
import { qbPlainText, qbWordDiff } from "@/lib/qb-diff";
import type { QbQuestionType, QbReviewContent, QbReviewField } from "@/lib/types";
import { cn } from "@/lib/utils";

// Q-04 বদলানো প্রশ্ন (wireframe Q04-Changed): বাঁয়ে "এখন যা চলছে", ডানে "নতুন লেখা"; শব্দ ধরে পার্থক্য।
// বাঁয়ে বাদ যাওয়া অংশ কাটা দাগে, ডানে নতুন অংশ চিহ্নিত (রং ছাড়াও দাগ/নিচের রেখা, শুধু রঙে নির্ভর না)।
// পার্থক্য সাধারণ লেখায় (সমীকরণ/ছবি লেখা হিসেবে); পুরো রূপ "নিজে ঠিক করুন"-এ দেখা যায়।

type Side = "old" | "new";

function Diff({ before, after, side, removed, added }: { before: string; after: string; side: Side; removed: string; added: string }) {
  const parts = qbWordDiff(qbPlainText(before), qbPlainText(after));
  return (
    <>
      {parts.map((part, index) => {
        if (part.kind === "same") return <span key={index}>{part.text}</span>;
        if (part.kind === "del" && side === "old")
          return (
            <del key={index} title={removed} className="rounded-sm bg-destructive/12 px-0.5 text-destructive decoration-2">
              {part.text}
            </del>
          );
        if (part.kind === "ins" && side === "new")
          return (
            <ins key={index} title={added} className="rounded-sm bg-success/15 px-0.5 font-semibold text-success underline decoration-2 underline-offset-2">
              {part.text}
            </ins>
          );
        return null;
      })}
    </>
  );
}

export function QbChangeView({
  type,
  before,
  after,
  changed,
  letters,
  labels,
}: {
  type: QbQuestionType;
  before: QbReviewContent;
  after: QbReviewContent;
  changed: QbReviewField[];
  letters: string[];
  labels: { note: string; now: string; next: string; removed: string; added: string; explanation: string; correct: string };
}) {
  const column = (side: Side) => {
    const own = side === "old" ? before : after;
    const diff = (a: string, b: string) => <Diff before={a} after={b} side={side} removed={labels.removed} added={labels.added} />;
    return (
      <div className={cn("flex min-w-0 flex-col gap-2 rounded-[10px] border px-3.5 py-3 text-[15px]", side === "new" && "border-primary/50")}>
        <h3 className="text-[13px] font-semibold text-muted-foreground">{side === "old" ? labels.now : labels.next}</h3>
        <p className="font-semibold">{changed.includes("text") ? diff(before.text, after.text) : qbPlainText(own.text)}</p>
        {type === "mcq" && own.options.length > 0 && (
          <ul className="flex flex-col gap-1">
            {own.options.map((option, index) => (
              <li key={index} className="flex items-center gap-2">
                <b className="w-4 shrink-0">{letters[index]}</b>
                <span className="min-w-0 flex-1">
                  {changed.includes("options") ? diff(before.options[index] ?? "", after.options[index] ?? "") : qbPlainText(option)}
                </span>
                {own.answer === index && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success px-2 py-0.5 text-xs font-semibold text-success-foreground">
                    <CheckIcon aria-hidden="true" className="size-3" />
                    {labels.correct}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p>
          <b className="text-muted-foreground">{labels.explanation}: </b>
          {changed.includes("explanation") ? diff(before.explanation, after.explanation) : qbPlainText(own.explanation)}
        </p>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-[10px] bg-muted/60 px-3.5 py-2.5 text-sm">{labels.note}</p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {column("old")}
        {column("new")}
      </div>
    </div>
  );
}
