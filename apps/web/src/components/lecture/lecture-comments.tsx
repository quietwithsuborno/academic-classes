import { MessageSquareIcon } from "lucide-react";
import { EmptyNote } from "@/components/common/empty-state";
import { lectureSettings } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { formatRelativeShort } from "@/lib/time-ago";
import type { LectureComment, LectureWatch } from "@/lib/types";
import { CommentForm, ReplyBox, type CommentFormLabels } from "./comment-form";
import { CommentList } from "./comment-list";
import { LectureReactions } from "./lecture-reactions";
import type { LectureT } from "./lecture-text";

/**
 * "মন্তব্য" (spec): header-এর ডানে like/dislike, লেখার ঘর, তালিকা (উত্তর একটু ভেতরে, শিক্ষকের নামে "শিক্ষক" tag)।
 * মন্তব্যগুলো server-এ আঁকা; client অংশ শুধু লেখার ঘর, "আরো দেখো" আর like/dislike।
 */
export function LectureComments({ watch, locale, t }: { watch: LectureWatch; locale: Locale; t: LectureT }) {
  const n = (value: number) => formatNumber(value, locale);
  const formLabels: CommentFormLabels = {
    input: t("comments.inputLabel"),
    placeholder: t("comments.placeholder"),
    send: t("comments.send"),
    sending: t("comments.sending"),
    sent: t("comments.sent"),
    failed: t("comments.failed"),
    cancel: t("comments.cancel"),
  };
  const form = { lectureId: watch.lectureId, maxLength: lectureSettings.commentMaxLength, locale };

  const comment = (item: LectureComment, reply: boolean) => (
    <div className="flex items-start gap-2.5">
      <span aria-hidden="true" className="size-9 shrink-0 rounded-full bg-muted" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="flex flex-wrap items-center gap-1.5 leading-snug">
          <b className="text-[15px]">{item.authorName}</b>
          {item.isTeacher && (
            <span className="inline-flex h-[18px] items-center rounded bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground">
              {t("comments.teacher")}
            </span>
          )}
          <span className="text-[13px] text-muted-foreground">{formatRelativeShort(item.postedAt, locale)}</span>
        </p>
        <p className="text-[15px] leading-snug break-words whitespace-pre-line">{item.text}</p>
        {!reply && lectureSettings.allowReplies && (
          <ReplyBox
            {...form}
            parentId={item.id}
            label={
              <>
                {t("comments.reply")}
                <span className="sr-only"> · {item.authorName}</span>
              </>
            }
            labels={{ ...formLabels, input: t("comments.replyLabel", { name: item.authorName }), placeholder: t("comments.replyPlaceholder") }}
          />
        )}
      </div>
    </div>
  );

  return (
    <section aria-labelledby="lecture-comments" className="flex flex-col gap-2.5 rounded-[10px] border bg-card px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="lecture-comments" className="flex items-center gap-2 text-[15px] font-bold">
          <MessageSquareIcon aria-hidden="true" className="size-5" />
          {t("comments.title")}
          <span className="font-normal text-muted-foreground">{t("comments.count", { count: n(watch.commentCount) })}</span>
        </h2>
        {lectureSettings.showReactions && (
          <LectureReactions
            lectureId={watch.lectureId}
            reactions={watch.reactions}
            locale={locale}
            labels={{ group: t("comments.reactLabel"), like: t("comments.like"), dislike: t("comments.dislike") }}
          />
        )}
      </div>
      <CommentForm {...form} parentId={null} labels={formLabels} />
      {watch.comments.length === 0 ? (
        <EmptyNote>{t("comments.empty")}</EmptyNote>
      ) : (
        <CommentList
          step={lectureSettings.commentsPerStep}
          moreLabel={t("comments.more")}
          items={watch.comments.map((item) => ({
            id: item.id,
            node: (
              <>
                {comment(item, false)}
                {item.replies.length > 0 && (
                  <ul className="mt-1 ml-11 flex flex-col gap-2">
                    {item.replies.map((reply) => (
                      <li key={reply.id}>{comment(reply, true)}</li>
                    ))}
                  </ul>
                )}
              </>
            ),
          }))}
        />
      )}
    </section>
  );
}
