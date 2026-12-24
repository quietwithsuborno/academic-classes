import { z } from "zod";

const videoId = /^[A-Za-z0-9_-]{11}$/;
const hosts = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"];

/** The id in a YouTube link, or in the id itself. Only the id is ever stored or opened. */
export function youtubeVideoId(text: string): string | undefined {
  if (videoId.test(text)) return text;
  if (!URL.canParse(text)) return undefined;
  const { protocol, hostname, pathname, searchParams } = new URL(text);
  if (!["https:", "http:"].includes(protocol) || !hosts.includes(hostname)) return undefined;

  const [first = "", second = ""] = pathname.split("/").slice(1);
  const id =
    hostname === "youtu.be"
      ? first
      : ["embed", "live", "shorts"].includes(first)
        ? second
        : (searchParams.get("v") ?? "");
  return videoId.test(id) ? id : undefined;
}

/** The id of the playlist in a YouTube link, also in the link of a video that was opened from it. */
export function youtubePlaylistId(text: string): string | undefined {
  if (!URL.canParse(text)) return undefined;
  const { protocol, hostname, searchParams } = new URL(text);
  if (!["https:", "http:"].includes(protocol) || !hosts.includes(hostname)) return undefined;
  const id = searchParams.get("list") ?? "";
  return /^[A-Za-z0-9_-]{2,64}$/.test(id) ? id : undefined;
}

const idIn = (find: (text: string) => string | undefined, message: string) =>
  z
    .string()
    .trim()
    .max(300)
    .transform((text, context) => {
      const id = find(text);
      if (id) return id;
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    });

/** Takes a link or an id, gives the id. */
export const youtubeVideoSchema = idIn(youtubeVideoId, "Not a YouTube video");

/** Query of GET /staff/youtube/video. */
export const youtubeVideoQuerySchema = z.object({ link: youtubeVideoSchema });
/** Query of GET /staff/youtube/playlist. */
export const youtubePlaylistQuerySchema = z.object({
  link: idIn(youtubePlaylistId, "Not a YouTube playlist"),
});
export type YoutubeQuery = z.infer<typeof youtubeVideoQuerySchema>;

/** Answer of GET /staff/youtube/video. */
export const youtubeVideoAnswerSchema = z.object({
  videoId: z.string(),
  title: z.string(),
  /** Empty when YouTube does not say, as before a live class. */
  durationSeconds: z.int().nullable(),
});
export type YoutubeVideo = z.infer<typeof youtubeVideoAnswerSchema>;

/** Answer of GET /staff/youtube/playlist, in the order of the playlist. */
export const youtubePlaylistAnswerSchema = z.object({
  videos: z.array(youtubeVideoAnswerSchema),
  /** Videos in the playlist that are private or deleted. */
  skipped: z.int(),
  /** The playlist is longer than one request reads. */
  hasMore: z.boolean(),
});
export type YoutubePlaylist = z.infer<typeof youtubePlaylistAnswerSchema>;
