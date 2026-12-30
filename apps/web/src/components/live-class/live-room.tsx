"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { ClockIcon, WifiOffIcon } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { formatTimer } from "@/lib/format";
import { currentTime } from "@/lib/schedule-format";
import type { LiveChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LiveChat, type LiveChatLabels, type LiveChatMode } from "./live-chat";
import { LiveStage } from "./live-stage";
import { LiveVideo, type LiveVideoLabels } from "./live-video";

/** before = শুরুর আগে (countdown); late = সময় হয়েছে, শিক্ষক আসেননি; postponed = পিছিয়েছে/বাতিল; ended = শেষ */
export type LivePhase = "before" | "late" | "postponed" | "live" | "ended";

const subscribeOnline = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/** ক্লাস শুরুর countdown; শূন্য হলে page refresh ছাড়াই ভিডিও আসে (LC-B03) */
function Countdown({
  startsAtMs,
  initialSeconds,
  locale,
  label,
  onDone,
}: {
  startsAtMs: number;
  initialSeconds: number;
  locale: Locale;
  label: string;
  onDone: () => void;
}) {
  const [left, setLeft] = useState(initialSeconds);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((startsAtMs - currentTime()) / 1000));
      setLeft(next);
      if (next === 0) {
        window.clearInterval(timer);
        onDone();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [startsAtMs, onDone]);
  return (
    <p
      role="timer"
      aria-label={label}
      className="text-[44px] leading-tight font-bold tabular-nums lg:text-[60px]"
    >
      {formatTimer(left, locale)}
    </p>
  );
}

// D-15-এর মূল অংশ: ভিডিও/বার্তা, নিচে ক্লাসের নাম, পাশে (mobile-এ নিচে) চ্যাট বা "এরপর কী"।
// পুরো screen (LC-B13): একই অংশ পুরো জানালা জুড়ে, পাশে চ্যাট (লুকানো যায়); phone আড়াআড়ি করলেও বামে ভিডিও, ডানে চ্যাট।
// ভিডিও চলার সময় desktop-এ চ্যাট শুরুতে লুকানো, ভিডিও পুরো চওড়া; "চ্যাট" button চাপলে ডান থেকে চ্যাট সরে আসে আর ভিডিও
// একটু ছোট হয় (developer, D-201)। পুরো screen-এও শুরুতে লুকানো। Mobile-এর page-এ চ্যাট আগের মতো ভিডিওর নিচে।
export function LiveRoom({
  initialPhase,
  startsAtMs,
  secondsToStart,
  videoId,
  videoFail,
  chatClosed,
  locale,
  beforeLabels,
  failLabels,
  stage,
  info,
  aside,
  chat,
  videoLabels,
}: {
  initialPhase: LivePhase;
  startsAtMs: number;
  secondsToStart: number;
  videoId: string;
  /** Mock: ভিডিও আর চ্যাটের সংযোগ নেই (LC-B12) */
  videoFail: boolean;
  chatClosed: boolean;
  locale: Locale;
  beforeLabels: { title: string; when: string; remaining: string };
  failLabels: { title: string; text: string; retry: string };
  /** late/postponed/ended-এর বার্তা (server-এ বানানো) */
  stage: ReactNode;
  info: ReactNode;
  /** ক্লাস শেষে চ্যাটের জায়গায় "এরপর কী" */
  aside: ReactNode;
  chat: {
    messages: LiveChatMessage[];
    pinned: string | null;
    me: { userId: string; name: string };
    labels: LiveChatLabels;
  };
  videoLabels: LiveVideoLabels;
}) {
  const [phase, setPhase] = useState(initialPhase);
  const [offline, setOffline] = useState(videoFail);
  const [videoError, setVideoError] = useState(false);
  const [videoKey, setVideoKey] = useState(0);
  const [full, setFull] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  // Effect-এর dependency-তে যায়, তাই একবারই বানানো (প্রতি render-এ নতুন function না)
  const [startLive] = useState(() => () => setPhase("live"));
  const [handleVideoError] = useState(() => () => setVideoError(true));
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  // Browser-এর পুরো screen থেকে Esc বা অন্য উপায়ে বের হলে আমাদের অবস্থাও বদলায়
  useEffect(() => {
    if (!full) return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [full]);

  const toggleFull = () => {
    if (full) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setFull(false);
      return;
    }
    setFull(true);
    // iPhone-এর মতো যেখানে element-এর পুরো screen নেই, সেখানে শুধু পুরো জানালা জুড়ে
    root?.requestFullscreen?.().catch(() => {});
  };

  const retry = () => {
    setOffline(false);
    setVideoError(false);
    setVideoKey((key) => key + 1);
  };

  const live = phase === "live";
  const isFull = full && live;
  const failed = offline || videoError;
  // ভিডিও চলছে: চ্যাট লুকানো যায়; শুরুর আগে, দেরি, পিছিয়েছে বা ভিডিও না এলে চ্যাট (বা তার বার্তা) সবসময় পাশে
  const watching = live && !failed;
  const chatMode: LiveChatMode =
    phase === "live"
      ? chatClosed
        ? "teacherClosed"
        : "open"
      : phase === "postponed"
        ? "closedUntil"
        : "notStarted";

  let stageView: ReactNode = stage;
  if (phase === "before") {
    stageView = (
      <LiveStage icon={<ClockIcon />}>
        <p className="text-sm font-semibold text-muted-foreground">
          {beforeLabels.title}
        </p>
        <Countdown
          startsAtMs={startsAtMs}
          initialSeconds={secondsToStart}
          locale={locale}
          label={beforeLabels.remaining}
          onDone={startLive}
        />
        <p className="text-sm text-muted-foreground">{beforeLabels.when}</p>
      </LiveStage>
    );
  } else if (live && failed) {
    stageView = (
      <LiveStage icon={<WifiOffIcon />}>
        <p role="alert" className="text-xl font-bold lg:text-2xl">
          {failLabels.title}
        </p>
        <p className="text-sm text-muted-foreground">{failLabels.text}</p>
        <button
          type="button"
          onClick={retry}
          className="mt-3 min-h-11 rounded-full clay-fill bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {failLabels.retry}
        </button>
      </LiveStage>
    );
  } else if (live) {
    stageView = (
      <LiveVideo
        key={videoKey}
        videoId={videoId}
        locale={locale}
        labels={videoLabels}
        full={isFull}
        chatOpen={chatOpen}
        onToggleFull={toggleFull}
        onToggleChat={() => setChatOpen((open) => !open)}
        onError={handleVideoError}
      />
    );
  }

  return (
    <div
      ref={setRoot}
      className={cn(
        isFull
          ? "fixed inset-0 z-50 flex bg-black"
          : "flex min-h-0 flex-1 flex-col max-lg:[@media(max-height:560px)]:flex-none lg:flex-row",
      )}
    >
      <div
        className={cn(
          isFull
            ? "flex min-w-0 flex-1 flex-col"
            : "flex shrink-0 flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-6 lg:pb-8",
        )}
      >
        {stageView}
        {!isFull && (
          <div className="px-4 pb-3 md:px-6 lg:px-0 lg:pb-0">{info}</div>
        )}
      </div>

      {phase === "ended" ? (
        <aside className="border-t lg:w-[400px] lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
          {aside}
        </aside>
      ) : (
        // লুকালেও চ্যাট mount থাকে (শুধু CSS-এ লুকানো), নইলে লেখা আর নিজের মেসেজ হারায়
        <div
          className={cn(
            "flex min-h-0 flex-col",
            isFull
              ? cn(
                  "w-[min(360px,45%)] shrink-0 border-l",
                  !chatOpen && "hidden",
                )
              : cn(
                  "flex-1 border-t max-lg:[@media(max-height:560px)]:h-[85dvh] max-lg:[@media(max-height:560px)]:flex-none lg:w-[400px] lg:flex-none lg:border-t-0 lg:border-l",
                  watching && !chatOpen && "lg:hidden",
                ),
            // ডান থেকে সরে আসা (শুধু transform, D-39)
            chatOpen &&
              "animate-in duration-200 slide-in-from-right-8 fade-in-0 motion-reduce:animate-none",
          )}
        >
          <LiveChat
            initialMessages={chat.messages}
            pinned={chat.pinned}
            mode={chatMode}
            connected={online && !offline}
            me={chat.me}
            locale={locale}
            labels={chat.labels}
            full={isFull}
            hideable={watching}
            portalContainer={isFull ? root : null}
            onHide={() => setChatOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
