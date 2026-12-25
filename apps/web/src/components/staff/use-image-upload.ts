"use client";

import { useEffect, useRef, useState } from "react";
import { copyImage, type ImageRejection, uploadImage } from "@/lib/api/image-upload";
import type { ImagePurpose, StoredImage } from "@/lib/api/staff-types";

export type ImageUploadState =
  | { state: "idle" }
  | { state: "uploading"; part: number }
  /** `before`: আগের ছবির id, ফেরানোর জন্য */
  | { state: "done"; before: string | null }
  | { state: "rejected"; why: ImageRejection }
  | { state: "failed" | "loggedOut"; file: File }
  | { state: "undoFailed" };

/** ছবিটা যে form-এর */
export type ImageOwner = { purpose: ImagePurpose; currentId: () => string | null; setImage: (image: StoredImage) => void };

/** Editor-এর গোড়ায় ডাকা, তাই ছবি ওঠার মাঝে অন্য অংশে গেলেও চলতে থাকে। */
export function useImageUpload({ purpose, currentId, setImage }: ImageOwner) {
  const [upload, setUpload] = useState<ImageUploadState>({ state: "idle" });
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const start = async (file: File) => {
    running.current?.abort();
    const stop = new AbortController();
    running.current = stop;
    setUpload({ state: "uploading", part: 0 });
    const result = await uploadImage(
      file,
      purpose,
      (part) => {
        if (!stop.signal.aborted) setUpload({ state: "uploading", part });
      },
      stop.signal,
    );
    // এর মাঝে থামানো হয়েছে বা অন্য ছবি দেওয়া হয়েছে
    if (running.current !== stop) return;
    running.current = null;
    if (result.state === "done") {
      const before = currentId();
      setImage(result.image);
      setUpload({ state: "done", before });
    } else if (result.state === "rejected") setUpload(result);
    else if (result.state === "stopped") setUpload({ state: "idle" });
    else setUpload({ state: result.state, file });
  };

  const stop = () => {
    running.current?.abort();
    running.current = null;
    setUpload({ state: "idle" });
  };

  const undo = async (id: string) => {
    setUpload({ state: "uploading", part: 1 });
    const image = await copyImage(id);
    if (image) setImage(image);
    setUpload(image ? { state: "idle" } : { state: "undoFailed" });
  };

  return { upload, start, stop, undo };
}
export type ImageUpload = ReturnType<typeof useImageUpload>;
