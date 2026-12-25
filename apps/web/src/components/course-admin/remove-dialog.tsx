"use client";

import { useTranslations } from "next-intl";
import { showQbToast } from "@/components/question-bank/qb-toast";
import { StaffConfirm } from "@/components/staff/staff-confirm";
import type { OutlinePart } from "@/lib/course-editor/course-saver";
import { useEditor } from "./editor-context";

export type Removal = {
  part: OutlinePart;
  key: string;
  name: string;
  /** ভেতরে কয়টা লেকচার */
  lectures: number;
  /** Database-এ গেছে; প্রকাশিত কোর্সে তার মানে সাইটেও আছে */
  isStored: boolean;
};

// বিষয়, অধ্যায় বা লেকচার সরানোর আগের প্রশ্ন (AS-B12)। প্রকাশিত কোর্সে সরানো জমা থাকে না, সাথে সাথে সাইট থেকেও যায়।
export function RemoveDialog({ removal: { part, key, name, lectures, isStored }, onClose }: { removal: Removal; onClose: () => void }) {
  const t = useTranslations("CourseAdmin.syllabus.remove");
  const ta = useTranslations("Admin");
  const { saver, state, explain } = useEditor();
  const isLive = isStored && state.course.status !== "draft";
  return (
    <StaffConfirm
      title={t("title", { name: name || t("noName") })}
      confirmLabel={t(part)}
      cancelLabel={ta("cancel")}
      onConfirm={async () => {
        const result = await saver.remove(part, key);
        if (result === "done") showQbToast(t("done"));
        return explain(result);
      }}
      onClose={onClose}
    >
      {part !== "lectures" && lectures > 0 && <p>{t.rich("inside", { count: lectures, b: (text) => <b>{text}</b> })}</p>}
      {isLive && <p>{t("live")}</p>}
      <p>{t("final")}</p>
    </StaffConfirm>
  );
}
