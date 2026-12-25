import { api } from "./client";
import { answerTime, ask, type Answered } from "./staff-call";
import type { YoutubePlaylist, YoutubeVideo } from "./staff-types";

// YouTube থেকে নাম আর সময় আনা (AS-B10)। API ডাকে, key শুধু সেখানে। একজন মিনিটে ১০ বার।

export type YoutubeProblem = "notFound" | "tooMany" | "offline" | "unavailable";

function problemOf(answer: Extract<Answered<unknown>, { ok: false }>): YoutubeProblem {
  if (!answer.reached) return "offline";
  if (answer.code === "YOUTUBE_NOT_FOUND" || answer.code === "VALIDATION") return "notFound";
  return answer.code === "RATE_LIMITED" ? "tooMany" : "unavailable";
}

export async function findVideo(link: string): Promise<YoutubeVideo | YoutubeProblem> {
  const answer = await ask(api.GET("/api/v1/staff/youtube/video", { params: { query: { link } }, signal: answerTime() }));
  return answer.ok ? answer.data : problemOf(answer);
}

export async function findPlaylist(link: string): Promise<YoutubePlaylist | YoutubeProblem> {
  const answer = await ask(api.GET("/api/v1/staff/youtube/playlist", { params: { query: { link } }, signal: answerTime() }));
  return answer.ok ? answer.data : problemOf(answer);
}

/** Link-এ playlist আছে কি না; ঠিক কি না তা API দেখে */
export const hasPlaylist = (link: string) => /[?&]list=[\w-]{2,}/.test(link);
