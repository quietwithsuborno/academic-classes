import {
  type YoutubePlaylist,
  youtubePlaylistAnswerSchema,
  youtubePlaylistQuerySchema,
  type YoutubeQuery,
  type YoutubeVideo,
  youtubeVideoAnswerSchema,
  youtubeVideoQuerySchema,
} from "@academic-classes/contracts/youtube";
import { Controller, Get, Query } from "@nestjs/common";
import { RequirePermission } from "../../http/access.js";
import { Answers } from "../../http/answers.js";
import { RateLimitPerPerson } from "../../http/rate-limit.guard.js";
import { YoutubeClient } from "./youtube-client.js";

/** Brings what YouTube knows, for the page to fill in. Nothing is saved here. */
@RateLimitPerPerson(10)
@Controller("staff/youtube")
export class YoutubeController {
  constructor(private readonly youtube: YoutubeClient) {}

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(youtubePlaylistAnswerSchema)
  @Get("playlist")
  playlist(
    @Query({ schema: youtubePlaylistQuerySchema }) { link }: YoutubeQuery,
  ): Promise<YoutubePlaylist> {
    return this.youtube.playlist(link);
  }

  @RequirePermission("catalog.manageCourses", "catalog.editOwnCourse")
  @Answers(youtubeVideoAnswerSchema)
  @Get("video")
  video(@Query({ schema: youtubeVideoQuerySchema }) { link }: YoutubeQuery): Promise<YoutubeVideo> {
    return this.youtube.video(link);
  }
}
