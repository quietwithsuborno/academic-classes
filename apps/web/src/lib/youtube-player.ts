// YouTube IFrame Player API (D-15 লাইভ ক্লাস): নিজের control দিয়ে থামানো, শব্দ, লাইভে ফেরা (LC-B05, LC-B06)।
// শুধু browser-এ ডাকা হয়। Script একবারই বসে; বাকিরা একই Promise পায়।
// নতুন package না (D-39): দরকারি অংশের type নিজে লেখা।

export type YouTubePlayer = {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
  /** D-10: গতি (০.২৫–২) */
  setPlaybackRate(rate: number): void;
  /** D-10: কতটা load হয়েছে (০–১) */
  getVideoLoadedFraction(): number;
  getPlayerState(): number;
  isMuted(): boolean;
};

export type YouTubePlayerOptions = {
  videoId: string;
  host?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
    onError?: () => void;
  };
};

type YouTubeNamespace = {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubeNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Player-এর অবস্থা: ০ = শেষ (D-10), ১ = চলছে, ২ = থেমে আছে */
export const YT_ENDED = 0;
export const YT_PLAYING = 1;
export const YT_PAUSED = 2;

let loading: Promise<YouTubeNamespace> | null = null;

export function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      loading = null;
      reject(new Error("YouTube API load failed"));
    };
    document.head.append(script);
  });
  return loading;
}
