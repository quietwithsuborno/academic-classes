// হোমওয়ার্কের file যাচাই (HW-B04): client (বাছার সময়) আর server action দুই জায়গায় একই নিয়ম।

import { openQuestionConfig } from "@/config/site";
import type { HomeworkFile } from "@/lib/types";

export const HOMEWORK_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const MAX_BYTES = openQuestionConfig.homeworkMaxFileMb * 1024 * 1024;

export function checkHomeworkFile(file: HomeworkFile): "type" | "size" | null {
  if (!/.\.(pdf|jpe?g|png)$/i.test(file.name)) return "type";
  return file.sizeBytes > 0 && file.sizeBytes <= MAX_BYTES ? null : "size";
}

/** Browser থেকে আসা data-র আকার আর নিয়ম দুটোই ঠিক কি না */
export function isHomeworkFile(value: unknown): value is HomeworkFile {
  const file = value as Partial<HomeworkFile> | null;
  return (
    typeof file?.name === "string" &&
    typeof file.sizeBytes === "number" &&
    checkHomeworkFile({ name: file.name, sizeBytes: file.sizeBytes }) === null
  );
}
