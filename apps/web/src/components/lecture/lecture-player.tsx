"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  CheckIcon,
  MaximizeIcon,
  MinimizeIcon,
  PauseIcon,
  PictureInPicture2Icon,
  PlayIcon,
  RectangleHorizontalIcon,
  RotateCcwIcon,
  SettingsIcon,
  SkipBackIcon,
  SkipForwardIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
} from "lucide-react";
import type { Locale } from "@/i18n/config";
import { formatNumber, formatPlaybackTime, getNumberLocale } from "@/lib/format";
import { cn } from "@/lib/utils";
import { YT_ENDED, YT_PLAYING, loadYouTubeApi, type YouTubePlayer } from "@/lib/youtube-player";
import { useLectureView } from "./lecture-view";

export type LecturePlayerLabels = {
  video: string;
  controls: string;
  play: string;
  pause: string;
  prev: string;
  next: string;
  mute: string;
  unmute: string;
  volume: string;
  seek: string;
  settings: string;
  speed: string;
  quality: string;
  qualityAuto: string;
  qualityNote: string;
  closeSettings: string;
  mini: string;
  miniExit: string;
  miniPlaying: string;
  theater: string;
  theaterExit: string;
  fullscreen: string;
  exitFullscreen: string;
  error: string;
  errorText: string;
  retry: string;
  replay: string;
};

/** আগের/পরের লেকচার (একই অধ্যায়ের); না থাকলে বা বন্ধ থাকলে null → button নিষ্ক্রিয় (বা `onNextBlocked`) */
export type PlayerNav = { href: string; title: string } | null;

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
/** চলার সময় কতক্ষণ চুপ থাকলে control লুকায় (ms) — YouTube-এর মতো */
const HIDE_AFTER = 3000;
/** দুবার চাপার মধ্যে সর্বোচ্চ ফাঁক (ms) */
const DOUBLE_TAP = 300;

const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const barButton = cn("grid size-11 shrink-0 place-items-center rounded-lg text-white hover:bg-white/10", ring);
const roundButton = cn("grid shrink-0 place-items-center rounded-full bg-black/40 text-white", ring);

/**
 * D-10-এর player (spec: YouTube format)। YouTube-এর নিজের control বন্ধ; আমাদের control ভিডিওর উপরেই, নিচের গাঢ় shade-এ।
 * Desktop (lg): progress bar, তার নিচে বাঁয়ে চালাও · আগের · পরের · শব্দ + মাত্রা · সময়, ডানে সেটিংস · ছোট window ·
 * বড় করে দেখো · পুরো screen। Mobile: মাঝে আগের · চালাও · পরের, উপরে ডানে সেটিংস, নিচে সময় আর পুরো screen, একদম নিচে
 * progress bar; চাপলে control আসে/যায়, দুই পাশে দুবার চাপলে ১০ সেকেন্ড পিছনে/সামনে।
 * Keyboard (YouTube-এর মতো): Space/K চালাও-থামাও, J/L ১০ সেকেন্ড, ←/→ ৫ সেকেন্ড, M শব্দ, F পুরো screen।
 */
export function LecturePlayer({
  videoId,
  startAt,
  durationSeconds,
  locale,
  prev,
  next,
  labels,
  saveEvery,
  onProgress,
  onEnded,
  onNextBlocked,
}: {
  videoId: string;
  startAt: number;
  /** YouTube জানানোর আগে পর্যন্ত মোট সময় */
  durationSeconds: number;
  locale: Locale;
  prev: PlayerNav;
  next: PlayerNav;
  labels: LecturePlayerLabels;
  /** কত সেকেন্ড পরপর `onProgress` */
  saveEvery: number;
  /** দেখার অবস্থান: কিছুক্ষণ পরপর, থামালে, page ছাড়লে */
  onProgress: (seconds: number) => void;
  /** শেষ পর্যন্ত পৌঁছালে (যেকোনো গতিতে, টেনে গেলেও) */
  onEnded: () => void;
  /** পরের লেকচার আছে কিন্তু বন্ধ: "পরের ভিডিও" চাপলে কারণ */
  onNextBlocked?: () => void;
}) {
  const { theater, setTheater, ended, setEnded, registerPlayer } = useLectureView();
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const lastTap = useRef<{ at: number; side: "left" | "right" | "middle" } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(startAt);
  const [duration, setDuration] = useState(durationSeconds);
  const [loaded, setLoaded] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(80);
  const [speed, setSpeed] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mini, setMini] = useState(false);
  const [full, setFull] = useState(false);
  const [active, setActive] = useState(true);
  const [skip, setSkip] = useState<{ side: "left" | "right"; key: number } | null>(null);

  // এখন কোথায়। Page নতুন হলে `startAt` বদলায় (save হওয়া অবস্থান), তাতে ভিডিও যেন আবার শুরু না হয়, তাই prop না দেখে এটা
  const position = useRef(startAt);
  const savedAt = useRef(startAt);
  // ভিডিওটা সত্যি চলেছে কি না; থামার জায়গা ভিডিওর চেয়ে বড় হলে YouTube চলার আগেই "শেষ" জানায়
  const played = useRef(false);

  // Parent থেকে প্রতি render-এ নতুন function আসে; effect যেন আবার না চলে
  const callbacks = useRef({ onEnded, onProgress });
  useEffect(() => {
    callbacks.current = { onEnded, onProgress };
  }, [onEnded, onProgress]);

  // YouTube player বসানো; `attempt` বদলালে (আবার চেষ্টা) নতুন করে
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let player: YouTubePlayer | null = null;
    // YouTube element-টাকে iframe দিয়ে বদলে দেয়, তাই React-এর বাইরের একটা div
    const target = document.createElement("div");
    host.append(target);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(target, {
          videoId,
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            playsinline: 1,
            iv_load_policy: 3,
            start: Math.floor(position.current),
          },
          events: {
            onReady: () => {
              playerRef.current = player;
              const total = player?.getDuration() ?? 0;
              if (total <= 0) return;
              setDuration(Math.floor(total));
              if (position.current >= total - 3) {
                position.current = 0;
                player?.seekTo(0, true);
              }
            },
            onStateChange: ({ data }) => {
              setPlaying(data === YT_PLAYING);
              if (data === YT_PLAYING) setEnded(false);
              if (data === YT_ENDED && !played.current) player?.seekTo(0, true);
              else if (data === YT_ENDED) {
                position.current = 0;
                savedAt.current = 0;
                setCurrent(Math.floor(player?.getDuration() ?? 0));
                setActive(true);
                setEnded(true);
                // Popup body-তে বসে, পুরো screen-এর ভেতরে দেখা যেত না
                if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                setFull(false);
                callbacks.current.onEnded();
              }
            },
            onError: () => setError(true),
          },
        });
      })
      .catch(() => setError(true));
    return () => {
      cancelled = true;
      player?.destroy();
      playerRef.current = null;
      target.remove();
      setEnded(false);
    };
  }, [videoId, attempt, setEnded]);

  // চলার সময় অবস্থান আর load হওয়া অংশ — আধা সেকেন্ডে একবার (প্রতি frame-এ না, D-39)
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const now = player.getCurrentTime();
      played.current = true;
      position.current = now;
      setCurrent(Math.floor(now));
      setLoaded(player.getVideoLoadedFraction());
      if (Math.abs(now - savedAt.current) >= saveEvery) save();
    }, 500);
    const save = () => {
      // শেষ হলে অবস্থান ০, সেটা "শেষ"-এর সাথেই যায়
      if (position.current === savedAt.current) return;
      savedAt.current = position.current;
      callbacks.current.onProgress(position.current);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
      // থামালে, অন্য লেকচারে বা page ছেড়ে গেলে
      save();
    };
  }, [playing, saveEvery]);

  // Browser-এর পুরো screen থেকে Esc বা অন্য উপায়ে বের হলে আমাদের অবস্থাও বদলায়
  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const wake = () => {
    setActive(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setActive(false), HIDE_AFTER);
  };

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.getPlayerState() === YT_PLAYING) player.pauseVideo();
    else player.playVideo();
    wake();
  };

  const seekTo = (seconds: number) => {
    const player = playerRef.current;
    if (!player) return;
    const target = Math.min(Math.max(0, seconds), duration);
    player.seekTo(target, true);
    position.current = target;
    setCurrent(Math.floor(target));
  };

  const seekBy = (delta: number) => {
    const player = playerRef.current;
    if (player) seekTo(player.getCurrentTime() + delta);
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isMuted()) player.unMute();
    else player.mute();
    setMuted(!player.isMuted());
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    const player = playerRef.current;
    if (!player) return;
    player.setVolume(value);
    if (value > 0 && muted) {
      player.unMute();
      setMuted(false);
    }
  };

  const changeSpeed = (value: number) => {
    setSpeed(value);
    playerRef.current?.setPlaybackRate(value);
  };

  const toggleFull = () => {
    if (full) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setFull(false);
      return;
    }
    setMini(false);
    setFull(true);
    // iPhone-এর মতো যেখানে element-এর পুরো screen নেই, সেখানে শুধু পুরো জানালা জুড়ে (CSS)। Phone-এ আড়াআড়ি করার চেষ্টা।
    rootRef.current
      ?.requestFullscreen?.()
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape"))
      .catch(() => {});
  };

  // "আমার নোট"-এর জন্য (D-240); `seekTo` প্রতি render-এ নতুন, তাই প্রতিবার জানানো
  useEffect(() => {
    registerPlayer({
      getTime: () => Math.floor(position.current),
      playFrom: (seconds) => {
        seekTo(seconds);
        playerRef.current?.playVideo();
        // ছোট window বা পুরো screen-এ ভিডিও এমনিতেই সামনে
        if (!mini && !full) rootRef.current?.scrollIntoView({ block: "nearest" });
      },
    });
    return () => registerPlayer(null);
  });

  // Keyboard: page-এর যেকোনো জায়গা থেকে, শুধু লেখার ঘরে বা button/link-এ Space চাপলে না
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") setSettingsOpen(false);
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='dialog']")) return;
      const player = playerRef.current;
      if (!player) return;
      const key = event.key.toLowerCase();
      const act = (fn: () => void) => {
        event.preventDefault();
        fn();
      };
      if (key === "k" || (key === " " && !target?.closest("button, a"))) act(togglePlay);
      else if (key === "j") act(() => seekBy(-10));
      else if (key === "l") act(() => seekBy(10));
      else if (key === "arrowleft") act(() => seekBy(-5));
      else if (key === "arrowright") act(() => seekBy(5));
      else if (key === "m") act(toggleMute);
      else if (key === "f") act(toggleFull);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ভিডিওর উপরে চাপা: desktop-এ চালাও/থামাও (দুবার = পুরো screen), touch-এ control আসে/যায়, দুই পাশে দুবার = ১০ সেকেন্ড
  const onSurfaceUp = (event: React.PointerEvent<HTMLDivElement>) => {
    // সেটিংস খোলা থাকলে প্রথম চাপে শুধু সেটা বন্ধ
    if (settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const side = x < 0.35 ? "left" : x > 0.65 ? "right" : "middle";
    const now = event.timeStamp;
    const previous = lastTap.current;
    const double = previous !== null && now - previous.at < DOUBLE_TAP && previous.side === side;
    lastTap.current = double ? null : { at: now, side };
    if (event.pointerType === "mouse") {
      if (double) toggleFull();
      else togglePlay();
      return;
    }
    if (double && side !== "middle") {
      seekBy(side === "left" ? -10 : 10);
      setSkip({ side, key: now });
      window.setTimeout(() => setSkip(null), 600);
      wake();
      return;
    }
    if (active && playing) {
      window.clearTimeout(hideTimer.current);
      setActive(false);
    } else wake();
  };

  const shown = active || !playing || settingsOpen;
  const time = `${formatPlaybackTime(current, locale)} / ${formatPlaybackTime(duration, locale)}`;
  const watched = duration > 0 ? current / duration : 0;
  const silent = muted || volume === 0;
  const speedText = (value: number) =>
    `${new Intl.NumberFormat(getNumberLocale(locale), { maximumFractionDigits: 2 }).format(value)}x`;

  const playLabel = playing ? labels.pause : ended ? labels.replay : labels.play;
  const playIcon = (className: string) => {
    if (playing) return <PauseIcon aria-hidden="true" className={cn(className, "fill-current")} />;
    if (ended) return <RotateCcwIcon aria-hidden="true" className={className} />;
    return <PlayIcon aria-hidden="true" className={cn(className, "fill-current")} />;
  };

  const navButton = (nav: PlayerNav, label: string, icon: ReactNode, className: string, onBlocked?: () => void) =>
    nav ? (
      <Link href={nav.href} aria-label={`${label}: ${nav.title}`} title={label} className={className}>
        {icon}
      </Link>
    ) : onBlocked ? (
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        onClick={() => {
          if (full) toggleFull();
          onBlocked();
        }}
        className={className}
      >
        {icon}
      </button>
    ) : (
      <button type="button" disabled aria-label={label} className={cn(className, "opacity-40")}>
        {icon}
      </button>
    );

  const progress = (
    <div className="group/seek relative flex h-3.5 items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-white">
      <span aria-hidden="true" className="absolute inset-x-0 h-1 bg-white/30 transition-[height] group-hover/seek:h-1.5" />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 h-1 origin-left bg-white/55 group-hover/seek:h-1.5"
        style={{ transform: `scaleX(${loaded})` }}
      />
      <span
        aria-hidden="true"
        className="absolute inset-x-0 h-1 origin-left bg-primary group-hover/seek:h-1.5"
        style={{ transform: `scaleX(${watched})` }}
      />
      <span
        aria-hidden="true"
        className="absolute size-3.5 -translate-x-1/2 rounded-full bg-primary"
        style={{ left: `${watched * 100}%` }}
      />
      <input
        type="range"
        min={0}
        max={duration}
        step={1}
        value={current}
        onChange={(event) => seekTo(Number(event.target.value))}
        onFocus={wake}
        aria-label={labels.seek}
        aria-valuetext={time}
        className="absolute inset-x-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );

  const settingsPanel = settingsOpen && (
    <div
      role="dialog"
      aria-label={labels.settings}
      className={cn(
        "z-30 flex flex-col gap-1 bg-neutral-900/95 p-2 text-white shadow-xl",
        // Desktop: control-এর উপরে ডানে; phone-এ নিচ থেকে ওঠা sheet; phone-এ পুরো screen-এ ডান পাশে (wireframe)
        full
          ? "absolute inset-y-0 right-0 w-[268px] overflow-y-auto max-lg:pt-3 lg:inset-y-auto lg:right-3 lg:bottom-16 lg:w-64 lg:rounded-xl"
          : "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:rounded-t-2xl max-lg:pb-[calc(8px+env(safe-area-inset-bottom))] lg:absolute lg:right-3 lg:bottom-16 lg:w-64 lg:rounded-xl"
      )}
    >
      <div className="flex items-center justify-between px-2">
        <h2 className="text-[15px] font-bold">{labels.speed}</h2>
        <button type="button" onClick={() => setSettingsOpen(false)} aria-label={labels.closeSettings} className={barButton}>
          <XIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      <ul className="flex flex-col gap-0.5">
        {SPEEDS.map((value) => (
          <li key={value}>
            <button
              type="button"
              aria-pressed={speed === value}
              onClick={() => changeSpeed(value)}
              className={cn(
                "flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-[15px] hover:bg-white/10",
                speed === value && "bg-white/15 font-bold",
                ring
              )}
            >
              {speedText(value)}
              {speed === value && <CheckIcon aria-hidden="true" className="size-4" />}
            </button>
          </li>
        ))}
      </ul>
      {/* YouTube-এর API এখন quality বদলাতে দেয় না; YouTube নিজে ইন্টারনেট অনুযায়ী ঠিক করে */}
      <p className="mt-1 flex items-baseline justify-between gap-2 border-t border-white/15 px-3 pt-2 text-[15px]">
        {labels.quality}
        <span className="text-white/80">{labels.qualityAuto}</span>
      </p>
      <p className="px-3 pb-1 text-xs text-white/60">{labels.qualityNote}</p>
    </div>
  );

  return (
    <div className="relative">
      {/* ছোট window-এ গেলে আগের জায়গা ফাঁকা থাকে না */}
      {mini && (
        <button
          type="button"
          onClick={() => setMini(false)}
          className={cn(
            "flex aspect-video w-full flex-col items-center justify-center gap-2 bg-neutral-900 text-white lg:rounded-xl",
            ring
          )}
        >
          <PictureInPicture2Icon aria-hidden="true" className="size-8 opacity-70" />
          <span className="text-[15px] font-semibold">{labels.miniPlaying}</span>
          <span className="text-sm text-white/70 underline">{labels.miniExit}</span>
        </button>
      )}
      <div
        ref={rootRef}
        data-full={full || undefined}
        role="region"
        aria-label={labels.video}
        onPointerMove={(event) => event.pointerType === "mouse" && wake()}
        onMouseLeave={() => playing && setActive(false)}
        className={cn(
          "relative overflow-hidden bg-black text-white select-none",
          full
            ? "fixed inset-0 z-[80] size-full"
            : mini
              ? "fixed right-4 bottom-4 z-50 aspect-video w-[400px] rounded-xl shadow-2xl"
              : cn("aspect-video w-full lg:rounded-xl", theater && "lg:max-h-[calc(100dvh-140px)] lg:rounded-none"),
          !shown && "cursor-none"
        )}
      >
        <div
          ref={hostRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full"
        />

        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-900 p-4 text-center">
            <p className="text-base font-bold">{labels.error}</p>
            <p className="text-sm text-white/75">{labels.errorText}</p>
            <button
              type="button"
              onClick={() => {
                setError(false);
                setAttempt((value) => value + 1);
              }}
              className={cn("mt-2 inline-flex h-11 items-center gap-2 rounded-[10px] border border-white/70 px-4 font-semibold hover:bg-white/10", ring)}
            >
              <RotateCcwIcon aria-hidden="true" className="size-4" />
              {labels.retry}
            </button>
          </div>
        ) : (
          <>
            {/* শেষ হলে YouTube নিজের অন্য ভিডিও দেখায়; সেগুলো ঢেকে মাঝে "আবার দেখো" (mobile-এ মাঝের button-ই) */}
            {ended && (
              <div aria-hidden="true" className="absolute inset-0 hidden place-items-center bg-black lg:grid">
                <span className="grid place-items-center gap-2 text-[15px] font-semibold">
                  <span className={cn(roundButton, "size-16 bg-white/15")}>
                    <RotateCcwIcon className="size-7" />
                  </span>
                  {labels.replay}
                </span>
              </div>
            )}
            {ended && <div aria-hidden="true" className="absolute inset-0 bg-black lg:hidden" />}

            {/* চাপার জায়গা (keyboard-এর জন্য নিচের button-গুলো আছে) */}
            <div aria-hidden="true" className="absolute inset-0" onPointerUp={onSurfaceUp} />

            {skip && (
              <span
                key={skip.key}
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute top-1/2 grid size-16 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-sm font-bold motion-safe:animate-[ping_0.6s_ease-out_1_reverse]",
                  skip.side === "left" ? "left-[12%]" : "right-[12%]"
                )}
              >
                {skip.side === "left" ? "−" : "+"}
                {formatNumber(10, locale)}
              </span>
            )}

            <div
              role="group"
              aria-label={labels.controls}
              onFocus={wake}
              className={cn(
                "pointer-events-none absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none",
                shown ? "opacity-100" : "opacity-0"
              )}
            >
              {/* ---------- Mobile / tablet (YouTube mobile-এর মতো) ---------- */}
              <div className="absolute inset-0 bg-black/35 lg:hidden" />
              <div className="lg:hidden">
                <div className={cn("pointer-events-auto absolute top-1 right-1", !shown && "pointer-events-none")}>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((open) => !open)}
                    aria-label={labels.settings}
                    aria-expanded={settingsOpen}
                    className={cn(roundButton, "size-11 bg-transparent")}
                  >
                    <SettingsIcon aria-hidden="true" className="size-[22px]" />
                  </button>
                </div>
                <div
                  className={cn(
                    "pointer-events-auto absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-center gap-7",
                    full && "gap-9",
                    !shown && "pointer-events-none"
                  )}
                >
                  {navButton(prev, labels.prev, <SkipBackIcon aria-hidden="true" className="size-6 fill-current" />, cn(roundButton, full ? "size-12" : "size-11"))}
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playLabel}
                    className={cn(roundButton, full ? "size-16" : "size-14")}
                  >
                    {playIcon("size-7")}
                  </button>
                  {navButton(next, labels.next, <SkipForwardIcon aria-hidden="true" className="size-6 fill-current" />, cn(roundButton, full ? "size-12" : "size-11"), onNextBlocked)}
                </div>
                <div
                  className={cn(
                    "pointer-events-auto absolute right-1 left-3 flex items-center justify-between",
                    full ? "bottom-4" : "bottom-2.5",
                    !shown && "pointer-events-none"
                  )}
                >
                  <span className="text-xs tabular-nums">{time}</span>
                  <button
                    type="button"
                    onClick={toggleFull}
                    aria-label={full ? labels.exitFullscreen : labels.fullscreen}
                    className={cn(roundButton, "size-11 bg-transparent")}
                  >
                    {full ? <MinimizeIcon aria-hidden="true" className="size-5" /> : <MaximizeIcon aria-hidden="true" className="size-5" />}
                  </button>
                </div>
                <div className={cn("pointer-events-auto absolute inset-x-0 -bottom-1.5", full && "inset-x-3.5 bottom-1", !shown && "pointer-events-none")}>
                  {progress}
                </div>
              </div>

              {/* ---------- Desktop ---------- */}
              <div
                className={cn(
                  "pointer-events-auto absolute inset-x-0 bottom-0 hidden flex-col gap-0.5 bg-linear-to-b from-transparent to-black/70 pt-10 pb-1 lg:flex",
                  !shown && "pointer-events-none"
                )}
              >
                <div className="mx-3">{progress}</div>
                <div className="flex items-center gap-0.5 px-2">
                  <button type="button" onClick={togglePlay} aria-label={playLabel} title={playLabel} className={barButton}>
                    {playIcon("size-[26px]")}
                  </button>
                  {navButton(prev, labels.prev, <SkipBackIcon aria-hidden="true" className="size-[22px] fill-current" />, barButton)}
                  {navButton(next, labels.next, <SkipForwardIcon aria-hidden="true" className="size-[22px] fill-current" />, barButton, onNextBlocked)}
                  <span className="group/vol flex items-center">
                    <button type="button" onClick={toggleMute} aria-label={silent ? labels.unmute : labels.mute} title={silent ? labels.unmute : labels.mute} className={barButton}>
                      {silent ? <VolumeXIcon aria-hidden="true" className="size-[22px]" /> : <Volume2Icon aria-hidden="true" className="size-[22px]" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={muted ? 0 : volume}
                      onChange={(event) => changeVolume(Number(event.target.value))}
                      aria-label={labels.volume}
                      className={cn("h-11 w-16 cursor-pointer accent-white", mini && "hidden", ring)}
                    />
                  </span>
                  {/* ছোট window-এ (৪০০px) সব ধরে না: শব্দের মাত্রা আর সময় লুকানো */}
                  {!mini && <span className="ml-2.5 text-sm whitespace-nowrap tabular-nums">{time}</span>}
                  <span className="flex-1" />
                  <button
                    type="button"
                    onClick={() => setSettingsOpen((open) => !open)}
                    aria-label={labels.settings}
                    aria-expanded={settingsOpen}
                    title={labels.settings}
                    className={barButton}
                  >
                    <SettingsIcon aria-hidden="true" className="size-[22px]" />
                  </button>
                  {!full && (
                    <>
                      <button
                        type="button"
                        onClick={() => setMini(!mini)}
                        aria-label={mini ? labels.miniExit : labels.mini}
                        aria-pressed={mini}
                        title={mini ? labels.miniExit : labels.mini}
                        className={barButton}
                      >
                        <PictureInPicture2Icon aria-hidden="true" className="size-[22px]" />
                      </button>
                      {!mini && (
                        <button
                          type="button"
                          onClick={() => setTheater(!theater)}
                          aria-label={theater ? labels.theaterExit : labels.theater}
                          aria-pressed={theater}
                          title={theater ? labels.theaterExit : labels.theater}
                          className={barButton}
                        >
                          <RectangleHorizontalIcon aria-hidden="true" className="size-[22px]" />
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={toggleFull}
                    aria-label={full ? labels.exitFullscreen : labels.fullscreen}
                    title={full ? labels.exitFullscreen : labels.fullscreen}
                    className={barButton}
                  >
                    {full ? <MinimizeIcon aria-hidden="true" className="size-[22px]" /> : <MaximizeIcon aria-hidden="true" className="size-[22px]" />}
                  </button>
                </div>
              </div>
            </div>
            {settingsPanel}
          </>
        )}
      </div>
    </div>
  );
}
