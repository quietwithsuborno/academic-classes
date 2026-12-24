import type { YoutubePlaylist, YoutubeVideo } from "@academic-classes/contracts/youtube";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { z } from "zod";
import { ENV } from "../../config/config.module.js";
import type { Env } from "../../config/env.js";
import { ApiError } from "../../http/api-error.js";

const TIMEOUT_MS = 8000;
/** The most YouTube gives in one call. */
const PER_CALL = 50;
/** Every call counts for the daily limit that all staff share. */
const MOST_VIDEOS = 200;
const DAY_SECONDS = 86_400;
/** A private playlist, and an id that cannot be one. YouTube does not say 404 for these. */
const notFound = new Set(["playlistItemsNotAccessible", "invalid"]);

const playlistPage = z.object({
  items: z.array(z.object({ contentDetails: z.object({ videoId: z.string() }) })),
  nextPageToken: z.string().optional(),
});
const videoList = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({ title: z.string() }),
      contentDetails: z.object({ duration: z.string().optional() }).optional(),
    }),
  ),
});
const failure = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});

/** Reads names and lengths from YouTube. It gets ids only, so no link from a request is opened. */
@Injectable()
export class YoutubeClient {
  private readonly logger = new Logger(YoutubeClient.name);

  constructor(@Inject(ENV) private readonly env: Env) {}

  async video(id: string): Promise<YoutubeVideo> {
    const [video] = await this.videos([id]);
    if (!video) throw new ApiError("YOUTUBE_NOT_FOUND");
    return video;
  }

  async playlist(id: string): Promise<YoutubePlaylist> {
    const ids: string[] = [];
    let page: string | undefined;
    do {
      const answer = await this.read("playlistItems", playlistPage, {
        part: "contentDetails",
        playlistId: id,
        ...(page && { pageToken: page }),
      });
      ids.push(...answer.items.map(({ contentDetails }) => contentDetails.videoId));
      page = answer.nextPageToken;
    } while (page && ids.length < MOST_VIDEOS);

    const chunks = Array.from({ length: Math.ceil(ids.length / PER_CALL) }, (_, index) =>
      ids.slice(index * PER_CALL, (index + 1) * PER_CALL),
    );
    const found = (await Promise.all(chunks.map((chunk) => this.videos(chunk)))).flat();
    const byId = new Map(found.map((video) => [video.videoId, video]));
    const videos = ids.flatMap((videoId) => byId.get(videoId) ?? []);
    return { videos, skipped: ids.length - videos.length, hasMore: page !== undefined };
  }

  /** YouTube leaves out the ones that are private or deleted. */
  private async videos(ids: string[]): Promise<YoutubeVideo[]> {
    const { items } = await this.read("videos", videoList, {
      part: "snippet,contentDetails",
      id: ids.join(","),
    });
    return items.map(({ id, snippet, contentDetails }) => ({
      videoId: id,
      title: snippet.title,
      durationSeconds: seconds(contentDetails?.duration),
    }));
  }

  private async read<T>(
    list: "playlistItems" | "videos",
    schema: z.ZodType<T>,
    query: Record<string, string>,
  ): Promise<T> {
    if (!this.env.YOUTUBE_API_KEY) throw new ApiError("YOUTUBE_UNAVAILABLE");
    const search = new URLSearchParams({ ...query, maxResults: String(PER_CALL) });
    const { status, body } = await this.get(`${this.env.YOUTUBE_API_URL}/${list}?${search}`);
    const reason = failure.safeParse(body).data?.error.errors[0]?.reason;
    if (status === 404 || (reason && notFound.has(reason))) {
      throw new ApiError("YOUTUBE_NOT_FOUND");
    }
    const answer = schema.safeParse(body);
    if (status === 200 && answer.success) return answer.data;
    // For example a wrong key, or no calls left today.
    this.logger.error({ status, reason }, "YouTube refused the request");
    throw new ApiError("YOUTUBE_UNAVAILABLE");
  }

  private async get(url: string): Promise<{ status: number; body: unknown }> {
    try {
      const response = await fetch(url, {
        // Not in the address, where a log could keep it.
        headers: { "X-Goog-Api-Key": this.env.YOUTUBE_API_KEY },
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return { status: response.status, body: await response.json() };
    } catch (error) {
      this.logger.warn({ err: error }, "YouTube does not answer");
      throw new ApiError("YOUTUBE_UNAVAILABLE");
    }
  }
}

/** YouTube writes a length like PT1H2M3S. Nothing useful is no length: a live class says P0D. */
export function seconds(duration = ""): number | null {
  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  const [days = 0, hours = 0, minutes = 0, rest = 0] = (parts ?? []).slice(1).map((n) => Number(n ?? 0));
  const total = ((days * 24 + hours) * 60 + minutes) * 60 + rest;
  return total > 0 && total <= DAY_SECONDS ? total : null;
}
