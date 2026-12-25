import { api } from "./client";
import { answerTime, ask } from "./staff-call";
import type { ImagePurpose, StoredImage } from "./staff-types";

// ছবি তোলা: API থেকে জায়গা নেওয়া, file সরাসরি storage-এ পাঠানো, তারপর API সেটা যাচাই করে সাইটের মাপে বানায়।

export const imageTypes = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 10 * 1024 * 1024;

export type ImageRejection = "type" | "tooLarge" | "tooManyPixels" | "broken";
export type UploadResult =
  | { state: "done"; image: StoredImage }
  | { state: "rejected"; why: ImageRejection }
  | { state: "failed" | "loggedOut" | "stopped" };

/** `onProgress`: ০ থেকে ১; ১ মানে file গেছে, এখন ছবি তৈরি হচ্ছে */
export async function uploadImage(
  file: File,
  purpose: ImagePurpose,
  onProgress: (part: number) => void,
  stop: AbortSignal,
): Promise<UploadResult> {
  const contentType = imageTypes.find((type) => type === file.type);
  if (!contentType) return { state: "rejected", why: "type" };
  if (file.size > MAX_BYTES) return { state: "rejected", why: "tooLarge" };
  if (file.size === 0) return { state: "rejected", why: "broken" };

  const failed = (code: string | null): UploadResult => ({
    state: stop.aborted ? "stopped" : code === "UNAUTHENTICATED" || code === "SESSION_REVOKED" ? "loggedOut" : "failed",
  });
  const place = await ask(
    api.POST("/api/v1/staff/files", {
      body: { purpose, contentType, byteSize: file.size },
      signal: AbortSignal.any([stop, answerTime()]),
    }),
  );
  if (!place.ok) return failed(place.code);
  if (!(await send(place.data.uploadUrl, file, onProgress, stop))) return failed(null);

  const finished = await ask(
    api.POST("/api/v1/staff/files/{id}/finish", {
      params: { path: { id: place.data.id } },
      // বড় ছবি ছোট করতে সময় লাগে
      signal: AbortSignal.any([stop, AbortSignal.timeout(60_000)]),
    }),
  );
  if (finished.ok) return { state: "done", image: finished.data };
  const why = finished.error?.rejected;
  // "missing": file পৌঁছায়নি, আবার চেষ্টা করলে হতে পারে
  return why && why !== "missing" ? { state: "rejected", why } : failed(finished.code);
}

/** fetch পাঠানোর অগ্রগতি জানায় না, তাই XMLHttpRequest */
function send(url: string, file: File, onProgress: (part: number) => void, stop: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (stop.aborted) return resolve(false);
    const request = new XMLHttpRequest();
    request.upload.onprogress = ({ loaded, total }) => onProgress(total ? loaded / total : 0);
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = request.onabort = request.ontimeout = () => resolve(false);
    stop.addEventListener("abort", () => request.abort(), { once: true });
    request.open("PUT", url);
    // জায়গাটা ৫ মিনিট খোলা থাকে
    request.timeout = 5 * 60_000;
    request.setRequestHeader("Content-Type", file.type);
    request.send(file);
  });
}

/** বদলে ফেলা ছবি ফিরিয়ে আনা: পুরোনোটা এক দিন থাকে, তাই তার নতুন কপি */
export async function copyImage(id: string): Promise<StoredImage | null> {
  const answer = await ask(api.POST("/api/v1/staff/files/{id}/copy", { params: { path: { id } }, signal: answerTime() }));
  return answer.ok ? answer.data : null;
}
