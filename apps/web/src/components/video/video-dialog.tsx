"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { LoaderCircleIcon, XIcon } from "lucide-react";
import { filledButton } from "@/components/common/buttons";
import { useLoginDialog } from "@/components/auth/login-dialog";
import { useLoginIntent } from "@/components/auth/login-intent";
import { getLectureVideo } from "@/lib/api/lecture-video";
import { growFromOrigin, shrinkToOrigin } from "@/lib/grow-motion";
import { YOUTUBE_IFRAME_ALLOW, youTubeEmbedUrl } from "@/lib/youtube";

/** কোন ভিডিও চালাতে হবে; লেখা server-এ চালু ভাষায় তৈরি (D-32) */
export type VideoRequest = {
  /** Popup-এর শিরোনাম, যেমন "লেকচার ১ · পদার্থবিজ্ঞানের পরিচয়" */
  title: string;
} & (
  | {
      /** সবার জন্য খোলা ভিডিও (ওভারভিউ, কেনার গাইড): YouTube-এর ১১ অক্ষরের ID (`getYouTubeId`) */
      videoId: string;
    }
  | {
      /** ফ্রি লেকচার: login ছাড়া দেখা যায় না (spec 3.2), আর কোন ভিডিও তা চাপার পর server থেকে আসে */
      lectureId: string;
    }
);

export type VideoDialogLabels = {
  close: string;
  /** শুধু যে page-এ লেকচার চলে */
  lecture?: { loading: string; failed: string; retry: string };
};

type Source = { state: "ready"; videoIds: string[] } | { state: "loading" } | { state: "failed" };

/** `origin`: যে button চাপা হলো — popup সেখান থেকে বড় হয়, বন্ধে সেখানে ফেরে (D-120) */
export type OpenVideo = (request: VideoRequest, origin?: HTMLElement | null) => void;

const VideoDialogContext = createContext<OpenVideo | null>(null);

/** Page-এর যেকোনো জায়গা থেকে popup player খোলা (কেনার card, সিলেবাস, পরে ভাসমান button — P3-8) */
export function useVideoDialog() {
  const open = useContext(VideoDialogContext);
  if (!open) throw new Error("useVideoDialog: VideoDialogProvider-এর ভেতরে ব্যবহার করতে হবে");
  return open;
}

// Popup player (P3-7; spec 3.2 "ফ্রি ভিডিও", 3.3 পেমেন্ট guide)।
// পুরো page-এ একটাই popup: যে button-ই চাপুক, এখানে ভিডিও চলে। Radix Dialog: Esc-এ বন্ধ, focus
// popup-এর ভেতরে আটকে থাকে, বন্ধ হলে focus আগের button-এ ফেরে, পেছনের page scroll হয় না।
// iframe শুধু popup খোলা থাকলে DOM-এ থাকে — বন্ধ করলে মুছে যায়, তাই ভিডিও/শব্দও থামে।
//
// Login: login দরকার এমন ভিডিওতে visitor চাপলে আগে login popup (A-03), login হলে সেই ভিডিও নিজে
// থেকে চালু (spec 3.2 "আগে login, তারপর ভিডিও"; A-B03, D-118)। আগের mock বার্তা (D-104) বাদ।
export function VideoDialogProvider({
  isLoggedIn,
  lectureVideos,
  labels,
  children,
}: {
  isLoggedIn: boolean;
  /** আগে থেকে জানা লেকচারের ভিডিও (admin-এর "যেমন দেখাবে"); বাকিগুলো চাপার পর server থেকে */
  lectureVideos?: Record<string, string[]>;
  labels: VideoDialogLabels;
  children: ReactNode;
}) {
  const [request, setRequest] = useState<VideoRequest | null>(null);
  const [source, setSource] = useState<Source>({ state: "loading" });
  /** কোন চাওয়াটা এখনকার: popup বন্ধ করে আরেকটা খুললে আগেরটার উত্তর আর বসে না */
  const latestLoad = useRef(0);
  const openLogin = useLoginDialog();

  // Radix নিজে focus ফেরায় শুধু তার নিজের Dialog.Trigger-এ; আমাদের button-গুলো page-এর নানা জায়গায়,
  // তাই খোলার button মনে রেখে বন্ধ হলে সেখানে focus ফেরানো (keyboard-এ জায়গা না হারায়)। একই button
  // থেকে popup বড় হয়ে ওঠে আর বন্ধে সেখানে ফেরে (D-120)। Click-এ Safari button-এ focus দেয় না, তাই
  // button নিজে আসে `origin`-এ; না এলে তখনকার focus-ওয়ালা element।
  const originRef = useRef<HTMLElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);

  const loadLecture = async (lectureId: string, title: string) => {
    const load = ++latestLoad.current;
    const known = lectureVideos?.[lectureId];
    if (known) return setSource({ state: "ready", videoIds: known });
    setSource({ state: "loading" });
    // Internet না থাকলে action নিজেই ব্যর্থ হয়
    const result = await getLectureVideo(lectureId).catch(() => ({ status: "failed" }) as const);
    if (load !== latestLoad.current) return;
    if (result.status === "ok") setSource({ state: "ready", videoIds: result.videoIds });
    else if (result.status === "failed") setSource({ state: "failed" });
    else {
      // Page খোলার পর login-এর মেয়াদ শেষ
      setRequest(null);
      openLogin({ type: "video.open", lectureId, title });
    }
  };
  const showVideo = (next: VideoRequest, origin?: HTMLElement | null) => {
    originRef.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    closingRef.current = false;
    setRequest(next);
    if ("videoId" in next) {
      latestLoad.current += 1;
      setSource({ state: "ready", videoIds: [next.videoId] });
    } else void loadLecture(next.lectureId, next.title);
  };
  const openVideo: OpenVideo = (next, origin) => {
    // Login popup বন্ধ হলে focus খোলার button-এ ফেরে, তারপর ভিডিও — তাই বন্ধের পরও focus ঠিক জায়গায়
    if ("lectureId" in next && !isLoggedIn) openLogin({ type: "video.open", lectureId: next.lectureId, title: next.title });
    else showVideo(next, origin);
  };
  useLoginIntent((intent) => {
    if (intent.type !== "video.open") return false;
    showVideo({ lectureId: intent.lectureId, title: intent.title });
    return true;
  });

  // Popup DOM-এ বসার মুহূর্তেই (ref callback) আসল জায়গা মেপে button থেকে বড় হওয়া শুরু
  const attachPanel = useCallback((node: HTMLDivElement | null) => {
    panelRef.current = node;
    if (node) growFromOrigin(node, backdropRef.current, originRef.current);
  }, []);

  // Esc, পেছনে চাপা বা ✕ — সব পথে আগে button-এ ফেরার animation, শেষ হলে popup মোছে
  const close = () => {
    const panel = panelRef.current;
    if (closingRef.current) return;
    latestLoad.current += 1;
    if (!panel) {
      setRequest(null);
      return;
    }
    closingRef.current = true;
    shrinkToOrigin(panel, backdropRef.current, originRef.current, () => {
      closingRef.current = false;
      setRequest(null);
    });
  };

  return (
    <VideoDialogContext.Provider value={openVideo}>
      {children}
      <Dialog.Root open={request !== null} onOpenChange={(open) => !open && close()}>
        <Dialog.Portal>
          {/* Animation সব `grow-motion.ts`-এ (Web Animations API); তাই এখানে CSS animation নেই — থাকলে Radix
              বন্ধের সময় আবার অপেক্ষা করত */}
          <Dialog.Overlay ref={backdropRef} className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md" />
          <Dialog.Content
            ref={attachPanel}
            onCloseAutoFocus={(event) => {
              const target = originRef.current;
              if (target?.isConnected) {
                event.preventDefault();
                target.focus();
              }
            }}
            // মাঝখানে বসানো `inset-0 m-auto` দিয়ে, translate দিয়ে না — animation-এর transform-এর সাথে যেন না মেশে
            className="fixed inset-0 z-50 m-auto flex h-fit w-[min(960px,calc(100%-32px))] origin-top-left flex-col gap-3 outline-none will-change-transform"
          >
            {request && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Dialog.Title className="min-w-0 truncate text-base font-semibold text-white lg:text-lg">
                    {request.title}
                  </Dialog.Title>
                  <Dialog.Close
                    aria-label={labels.close}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <XIcon aria-hidden="true" className="size-6" />
                  </Dialog.Close>
                </div>
                {/* ভিডিওর নিজের কোনো বর্ণনা নেই; screen reader-এর জন্য শিরোনামই যথেষ্ট */}
                <Dialog.Description className="sr-only">{request.title}</Dialog.Description>
                <div className="aspect-video overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10">
                  {source.state === "ready" ? (
                    <iframe
                      src={youTubeEmbedUrl(source.videoIds)}
                      title={request.title}
                      allow={YOUTUBE_IFRAME_ALLOW}
                      allowFullScreen
                      className="size-full border-0"
                    />
                  ) : (
                    <div role="status" className="flex size-full flex-col items-center justify-center gap-4 px-4 text-center text-white">
                      {source.state === "loading" ? (
                        <>
                          <LoaderCircleIcon aria-hidden="true" className="size-8 animate-spin motion-reduce:animate-none" />
                          <span className="sr-only">{labels.lecture?.loading}</span>
                        </>
                      ) : (
                        <>
                          <p className="text-[15px]">{labels.lecture?.failed}</p>
                          {"lectureId" in request && (
                            <button
                              type="button"
                              onClick={() => void loadLecture(request.lectureId, request.title)}
                              className={filledButton}
                            >
                              {labels.lecture?.retry}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </VideoDialogContext.Provider>
  );
}

/** Server component-এর ভেতরে popup খোলার button (যেমন কেনার card-এর "কীভাবে কিনবেন?") */
export function VideoButton({
  video,
  className,
  children,
}: {
  video: VideoRequest;
  className?: string;
  children: ReactNode;
}) {
  const open = useVideoDialog();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) => open(video, event.currentTarget)}
      className={className}
    >
      {children}
    </button>
  );
}
