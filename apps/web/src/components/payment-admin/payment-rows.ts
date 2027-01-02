import { getTranslations } from "next-intl/server";
import type { Locale } from "@/i18n/config";
import type { AttemptList, PaymentList } from "@/lib/api/staff-types";
import { formatPrice } from "@/lib/format";
import { localize } from "@/lib/localized";
import type { PaymentOutcome } from "@/lib/payment-check";
import { formatClock, formatDateTime, formatFullDate, formatRecentMoment, toDhakaInput } from "@/lib/schedule-format";
import { formatRelativeShort } from "@/lib/time-ago";

// G-26 আর G-27-এর সারি, লেখা server-এ তৈরি। নম্বর আর ID ইংরেজি অঙ্কে, provider-এর app-এর সাথে মেলাতে সহজ।

export type AttemptRow = {
  id: string;
  name: string;
  orderNumber: string;
  /** `warning`: আগেই আছে, বা আরেকটা অর্ডারেও আছে (D-330) */
  courses: { id: string; title: string; price: string; warning: string | null }[];
  totalTaka: number;
  price: string;
  /** সারির এক লাইন ("bKash · 8N7A6B5C4D") */
  given: string;
  /** খোলা সারিতে */
  gave: string;
  sentTo: string;
  sentAt: string;
  /** ISO, লেখা সময়ের সাথে মেলাতে */
  orderedAt: string;
  ago: string;
  /** ঘরগুলোর শুরুর মান */
  sentOn: string;
  transactionId: string;
  numberId: string;
  isOwn: boolean;
  ownsAll: boolean;
};
export type NumberOption = { value: string; label: string; provider: PaymentList["payments"][number]["number"]["provider"] };
export type AttemptPage = { rows: AttemptRow[]; more: boolean; waiting: number; numbers: NumberOption[] };

const fullMoment = (iso: string, locale: Locale) => `${formatFullDate(iso, locale)}, ${formatClock(iso, locale)}`;

export async function buildAttempts({ attempts, more, waiting, numbers }: AttemptList, locale: Locale): Promise<AttemptPage> {
  const t = await getTranslations("PaymentAdmin");
  const rows = attempts.map((attempt): AttemptRow => {
    const { transactionId, sender, student, sentAt } = attempt;
    const number = numbers.find(({ id }) => id === attempt.numberId);
    const provider = number && t(`providers.${number.provider}`);
    const from = sender && (sender.length <= 4 ? t("lastDigits", { digits: sender }) : t("number", { number: sender }));
    return {
      id: attempt.id,
      name: student.name,
      orderNumber: attempt.orderNumber,
      courses: attempt.courses.map(({ id, title, priceTaka, isOwned, otherOrder }) => ({
        id,
        title: localize(title, locale),
        price: formatPrice(priceTaka, locale),
        // নিজের পেমেন্ট নিজে যাচাই করা যায় না, তাই সেখানে সতর্ক করারও কিছু নেই
        warning: attempt.isOwn
          ? null
          : [
              isOwned && t("check.hasCourse"),
              otherOrder && t(otherOrder.isPaid ? "check.otherPaid" : "check.otherWaiting", { order: otherOrder.orderNumber }),
            ]
              .filter(Boolean)
              .join(" ") || null,
      })),
      totalTaka: attempt.totalTaka,
      price: formatPrice(attempt.totalTaka, locale),
      given: [provider, transactionId ?? (sender && sender.length > 4 ? sender : from)].filter(Boolean).join(" · "),
      gave: [transactionId && t("transactionIdIs", { id: transactionId }), from].filter(Boolean).join(", "),
      sentTo: number ? `${provider}, ${number.number}` : t("notSaid"),
      sentAt: fullMoment(sentAt, locale),
      orderedAt: attempt.orderedAt,
      ago: formatRelativeShort(sentAt, locale),
      sentOn: toDhakaInput(sentAt).slice(0, 10),
      transactionId: transactionId ?? "",
      numberId: number?.id ?? "",
      isOwn: attempt.isOwn,
      ownsAll: attempt.ownsAll,
    };
  });
  return {
    rows,
    more,
    waiting,
    numbers: numbers.map(({ id, provider, number, active }) => {
      const label = `${t(`providers.${provider}`)} · ${number}`;
      return { value: id, provider, label: active ? label : t("oldNumber", { number: label }) };
    }),
  };
}

export type PaymentRow = {
  id: string;
  name: string;
  orderNumber: string;
  courses: string;
  received: string;
  outcome: PaymentOutcome;
  /** কয়েক সেকেন্ড, Worker কোর্স খোলা পর্যন্ত */
  activating: boolean;
  /** দাম আর টাকা না মিললে, বা কিছু চালু না হলে */
  mark: string | null;
  provider: string;
  checkedAt: string;
  /** যিনি দেখছেন তিনি ভুল ঠিক করতে পারেন কি না (PC-B02–B04) */
  canCorrect: PaymentList["payments"][number]["canCorrect"];
  /** টাকা এখন যে অর্ডারে; কোনোটায় না থাকলে null */
  fromOrder: string | null;
  transactionId: string;
  details: [name: string, value: string][][];
};

export async function buildPayments({ payments }: PaymentList, locale: Locale): Promise<PaymentRow[]> {
  const t = await getTranslations("PaymentAdmin");
  return payments.map((payment): PaymentRow => {
    const { amountTaka, totalTaka, outcome, number, correction } = payment;
    /** ঠিক করার পরে টাকা আর কোনো অর্ডারে নেই */
    const gone = correction && !correction.onOrder ? (correction.kind === "neverCame" ? "never" : "waiting") : null;
    const movedFrom = correction?.onOrder && correction.firstOrder !== payment.orderNumber ? correction.firstOrder : null;
    const came = formatPrice(amountTaka, locale);
    const taka = formatPrice(Math.abs(amountTaka - totalTaka), locale);
    const activating = !gone && outcome === "settled" && payment.courses.some(({ isOpen }) => !isOpen);
    const courses = payment.courses.map(({ title }) => localize(title, locale)).join(", ");
    const provider = t(`providers.${number.provider}`);
    const checkedAt = fullMoment(payment.checkedAt, locale);
    const state = gone ? "stopped" : outcome === "underpaid" ? "closed" : outcome === "alreadyOwned" ? "owned" : activating ? "activating" : "open";
    return {
      id: payment.id,
      name: payment.student.name,
      orderNumber: payment.orderNumber,
      courses,
      received: came,
      outcome,
      activating,
      mark: gone
        ? t(`mark.${gone}`)
        : movedFrom
          ? t("mark.moved", { order: movedFrom })
          : outcome === "underpaid"
            ? t("mark.less", { taka })
            : outcome === "alreadyOwned"
              ? t("mark.owned")
              : activating
                ? t("mark.activating")
                : amountTaka > totalTaka
                  ? t("mark.more", { taka })
                  : null,
      provider,
      checkedAt,
      canCorrect: payment.canCorrect,
      fromOrder: gone ? null : payment.orderNumber,
      transactionId: payment.transactionId,
      details: [
        [
          [t("detail.order"), gone === "waiting" ? t("detail.firstWritten", { order: payment.orderNumber }) : payment.orderNumber],
          [t("detail.course"), courses],
          [t("detail.state"), t(`detail.${state}`)],
          [
            t("detail.received"),
            gone ? t(`detail.${gone}`, { came }) : amountTaka === totalTaka ? came : t(amountTaka < totalTaka ? "detail.less" : "detail.more", { came, taka }),
          ],
        ],
        [
          [t("detail.number"), `${provider} · ${number.number}`],
          [t("detail.transactionId"), gone === "never" ? t("detail.freeId", { id: payment.transactionId }) : payment.transactionId],
          [t("detail.receivedAt"), formatDateTime(payment.receivedAt, locale)],
          [t("detail.checkedBy"), `${payment.checkedBy}, ${checkedAt}`],
          ...(movedFrom ? [[t("detail.firstOrder"), movedFrom] satisfies [string, string]] : []),
          ...(correction
            ? [
                [
                  t(gone ? `detail.${gone}By` : "detail.movedBy"),
                  `${correction.by}, ${formatRecentMoment(correction.at, locale)}`,
                ] satisfies [string, string],
              ]
            : []),
        ],
      ],
    };
  });
}
