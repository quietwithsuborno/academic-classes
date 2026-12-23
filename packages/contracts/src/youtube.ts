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

/** Takes a link or an id, gives the id. */
export const youtubeVideoSchema = z
  .string()
  .trim()
  .max(300)
  .transform((text, context) => {
    const id = youtubeVideoId(text);
    if (id) return id;
    context.addIssue({ code: "custom", message: "Not a YouTube video" });
    return z.NEVER;
  });
