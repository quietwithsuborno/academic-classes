// YouTube ভিডিওর ছোট সাহায্যকারী (P3-7)।
// Admin যেকোনো রূপের YouTube link দেবেন (watch?v=, youtu.be/, embed/, shorts/); আমরা শুধু ভিডিওর ID রাখি।

const ID_PATTERN = /^[\w-]{11}$/;

/** YouTube link থেকে ১১ অক্ষরের ভিডিও ID; চেনা না গেলে null (তখন ভিডিওর অংশ দেখায় না) */
export function getYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  if (ID_PATTERN.test(url)) return url;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") {
      id = parsed.pathname.slice(1);
    } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = parsed.searchParams.get("v") ?? parsed.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? null;
    }
    return id && ID_PATTERN.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Embed-এর URL। `youtube-nocookie.com`: ভিডিও চালু না করা পর্যন্ত YouTube cookie বসায় না।
 * `autoplay=1`: user চাপার পরেই iframe বসে, তাই সাথে সাথে চালু (কিছু iPhone-এ আবার চাপতে হতে পারে, C-B12)।
 * `rel=0`: শেষে শুধু একই channel-এর ভিডিও; `playsinline=1`: iPhone-এ পুরো screen-এ লাফ না দিয়ে জায়গাতেই চলে।
 * কয়েকটা ID দিলে (কয়েক পার্টের লেকচার) একটার পর একটা চলে।
 */
export function youTubeEmbedUrl([id, ...next]: string[]): string {
  const params = new URLSearchParams({ autoplay: "1", rel: "0", playsinline: "1" });
  if (next.length > 0) params.set("playlist", next.join(","));
  return `https://www.youtube-nocookie.com/embed/${id}?${params}`;
}

/** iframe-এর `allow`: autoplay আর full screen ছাড়া কিছু লাগে না */
export const YOUTUBE_IFRAME_ALLOW = "autoplay; encrypted-media; picture-in-picture; fullscreen";
