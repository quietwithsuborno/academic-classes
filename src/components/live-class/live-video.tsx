"use client";

import { useEffect, useRef, useState } from "react";
import { MaximizeIcon, MessageSquareIcon, MinimizeIcon, PauseIcon, PlayIcon, Volume2Icon, VolumeXIcon } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/lib/format";
import { fillTemplate } from "@/lib/live-chat";
import { currentTime } from "@/lib/schedule-format";
import { cn } from "@/lib/utils";
import { YT_PAUSED, YT_PLAYING, loadYouTubeApi, type YouTubePlayer } from "@/lib/youtube-player";

export type LiveVideoLabels = {
  video: string;
  controls: string;
  play: string;
  pause: string;
  mute: string;
  unmute: string;
  volume: string;
  live: string;
  goLive: string;
  /** `{count}` বসে */
  behind: string;
  fullscreen: string;
  exitFullscreen: string;
  chat: string;
};

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const iconButton = cn("grid size-11 shrink-0 place-items-center rounded-full hover:bg-white/10", focusRing);
/** কতক্ষণ পিছিয়ে থাকলে "লাইভে যাও" দেখায় (ms) */
const BEHIND_AFTER = 5000;

// D-15-এর ভিডিও (LC-B05, LC-B06): YouTube Live website-এর ভেতরে, YouTube-এর নিজের control বন্ধ। আমাদের control
// ভিডিওর নিচে, ভিডিওর উপরে কিছু বসে না। থামালে যতক্ষণ থেমে ছিল ততটা পিছিয়ে; "লাইভে যাও" চাপলে এখনকার জায়গায়।
// লাইভে গতি বদলানো নেই।
export function LiveVideo({
  videoId,
  locale,
  labels,
  full,
  chatOpen,
  onToggleFull,
  onToggleChat,
  onError,
}: {
  videoId: string;
  locale: Locale;
  labels: LiveVideoLabels;
  full: boolean;
  chatOpen: boolean;
  onToggleFull: () => void;
  onToggleChat: () => void;
  onError: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const behindBaseRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(80);
  const [behindMs, setBehindMs] = useState(0);
  const [paused, setPaused] = useState(false);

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
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, fs: 0, rel: 0, playsinline: 1, iv_load_policy: 3 },
          events: {
            onReady: () => {
              playerRef.current = player;
            },
            onStateChange: ({ data }) => {
              const now = currentTime();
              if (data === YT_PAUSED) {
                pausedAtRef.current ??= now;
                setPaused(true);
              }
              if (data === YT_PLAYING) {
                if (pausedAtRef.current !== null) behindBaseRef.current += now - pausedAtRef.current;
                pausedAtRef.current = null;
                setPaused(false);
                setBehindMs(behindBaseRef.current);
              }
              setPlaying(data === YT_PLAYING);
            },
            onError,
          },
        });
      })
      .catch(onError);
    return () => {
      cancelled = true;
      player?.destroy();
      playerRef.current = null;
      target.remove();
    };
  }, [videoId, onError]);

  // থেমে থাকলে কত পিছিয়ে তা বাড়তে থাকে; প্রতি ১০ সেকেন্ডে একবার (প্রতি frame-এ না, D-39)
  useEffect(() => {
    if (!paused) return;
    const update = () => {
      const pausedAt = pausedAtRef.current;
      if (pausedAt !== null) setBehindMs(behindBaseRef.current + currentTime() - pausedAt);
    };
    update();
    const timer = window.setInterval(update, 10_000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const behind = paused || behindMs >= BEHIND_AFTER;

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  };

  const goLive = () => {
    const player = playerRef.current;
    if (!player) return;
    const pausedAt = pausedAtRef.current;
    const totalMs = behindBaseRef.current + (pausedAt === null ? 0 : currentTime() - pausedAt);
    // আসল লাইভে duration = লাইভের শেষ মাথা; নমুনা ভিডিওতে যতটা পিছিয়েছিল ততটা সামনে
    player.seekTo(Math.min(player.getDuration(), player.getCurrentTime() + totalMs / 1000), true);
    behindBaseRef.current = 0;
    pausedAtRef.current = null;
    setBehindMs(0);
    setPaused(false);
    player.playVideo();
  };

  const toggleMute = () => {
    const player = playerRef.current;
    if (!player) return;
    if (muted) player.unMute();
    else player.mute();
    setMuted(!muted);
  };

  const changeVolume = (value: number) => {
    const player = playerRef.current;
    setVolume(value);
    if (!player) return;
    player.setVolume(value);
    if (value > 0 && muted) {
      player.unMute();
      setMuted(false);
    }
  };

  const minutes = Math.max(1, Math.round(behindMs / 60_000));
  const silent = muted || volume === 0;

  return (
    <div className={cn("flex flex-col bg-black text-white", full ? "min-h-0 flex-1" : "shrink-0 lg:overflow-hidden lg:rounded-[10px]")}>
      <div
        ref={hostRef}
        role="region"
        aria-label={labels.video}
        className={cn(
          "relative bg-black [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full",
          // Desktop-এ চ্যাট লুকানো থাকলে ভিডিও পুরো চওড়া; উঁচু হয়ে নিচের control যেন screen-এর বাইরে না যায় (D-201) —
          // উপরের বার + ফাঁক + control বাদে যতটুকু; চওড়া বেশি হলে দুই পাশে কালো
          full ? "min-h-0 flex-1" : "aspect-video lg:max-h-[calc(100dvh-172px)]"
        )}
      />
      <div role="group" aria-label={labels.controls} className="flex h-12 shrink-0 items-center gap-1 bg-neutral-900 px-1.5 lg:px-3">
        <button type="button" onClick={togglePlay} aria-label={playing ? labels.pause : labels.play} className={iconButton}>
          {playing ? <PauseIcon aria-hidden="true" className="size-5" /> : <PlayIcon aria-hidden="true" className="size-5" />}
        </button>
        {/* শব্দ শুধু desktop-এ (phone-এ phone-এর নিজের button) */}
        <div className="hidden items-center gap-1 lg:flex">
          <button type="button" onClick={toggleMute} aria-label={silent ? labels.unmute : labels.mute} className={iconButton}>
            {silent ? <VolumeXIcon aria-hidden="true" className="size-5" /> : <Volume2Icon aria-hidden="true" className="size-5" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={muted ? 0 : volume}
            onChange={(event) => changeVolume(Number(event.target.value))}
            aria-label={labels.volume}
            className="mr-2 h-11 w-28 cursor-pointer accent-white"
          />
        </div>
        {behind ? (
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={goLive}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/70 px-3 text-sm font-bold hover:bg-white/10",
                focusRing
              )}
            >
              <span aria-hidden="true" className="size-2 rounded-full bg-white/60" />
              {labels.goLive}
            </button>
            <span className="text-[13px] text-white/80">
              {fillTemplate(labels.behind, { count: formatNumber(minutes, locale) })}
            </span>
          </span>
        ) : (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-bold text-black">
            <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
            {labels.live}
          </span>
        )}
        <span className="flex-1" />
        {/* চ্যাট খোলা/লুকানো: পুরো screen-এ সব মাপে, page-এ শুধু desktop-এ (নিচে mobile-এ চ্যাট সবসময় ভিডিওর নিচে; D-201) */}
        <button
          type="button"
          onClick={onToggleChat}
          aria-pressed={chatOpen}
          className={cn(
            "mr-1 inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold",
            !full && "max-lg:hidden",
            chatOpen ? "bg-white text-black" : "border border-white/70 hover:bg-white/10",
            focusRing
          )}
        >
          <MessageSquareIcon aria-hidden="true" className="size-4" />
          {labels.chat}
        </button>
        <button
          type="button"
          onClick={onToggleFull}
          aria-label={full ? labels.exitFullscreen : labels.fullscreen}
          className={iconButton}
        >
          {full ? <MinimizeIcon aria-hidden="true" className="size-5" /> : <MaximizeIcon aria-hidden="true" className="size-5" />}
        </button>
      </div>
    </div>
  );
}
