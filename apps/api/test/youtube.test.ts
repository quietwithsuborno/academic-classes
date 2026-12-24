import { youtubePlaylistId, youtubeVideoId } from "@academic-classes/contracts/youtube";
import { expect, it } from "vitest";

const id = "dQw4w9WgXcQ";

it.each([
  id,
  `https://www.youtube.com/watch?v=${id}&list=PL123`,
  `https://m.youtube.com/watch?app=desktop&v=${id}`,
  `https://youtu.be/${id}?si=abc`,
  `https://www.youtube.com/embed/${id}`,
  `https://youtube.com/live/${id}?feature=share`,
  `https://youtube.com/shorts/${id}`,
])("finds the video in %s", (text) => {
  expect(youtubeVideoId(text)).toBe(id);
});

it.each([
  "",
  "short",
  `${id}x`,
  `https://evil.test/watch?v=${id}`,
  `https://youtube.com.evil.test/watch?v=${id}`,
  `javascript:https://youtu.be/${id}`,
  "https://www.youtube.com/playlist?list=PL123",
  "https://www.youtube.com/watch?v=too-short",
])("refuses %s", (text) => {
  expect(youtubeVideoId(text)).toBeUndefined();
});

it.each([
  "https://www.youtube.com/playlist?list=PL123-_x",
  `https://www.youtube.com/watch?v=${id}&list=PL123-_x&index=2`,
  `https://youtu.be/${id}?list=PL123-_x`,
])("finds the playlist in %s", (text) => {
  expect(youtubePlaylistId(text)).toBe("PL123-_x");
});

it.each([
  "",
  "PL123",
  `https://www.youtube.com/watch?v=${id}`,
  "https://evil.test/playlist?list=PL123",
  "https://www.youtube.com/playlist?list=PL123%26key%3Dx",
])("finds no playlist in %s", (text) => {
  expect(youtubePlaylistId(text)).toBeUndefined();
});
