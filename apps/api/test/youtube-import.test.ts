import { fakeYoutubeKey, startFakeYoutube } from "@academic-classes/testing/fake-youtube";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { seconds } from "../src/modules/learning/youtube-client.js";
import { startStaffApp } from "./staff-app.js";

let youtube: Awaited<ReturnType<typeof startFakeYoutube>>;
let staff: Awaited<ReturnType<typeof startStaffApp>>;
let withoutKey: Awaited<ReturnType<typeof startStaffApp>>;

const videoId = (index: number) => `video${String(index).padStart(6, "0")}`;
const link = (list: string) => `https://www.youtube.com/playlist?list=${list}`;

beforeAll(async () => {
  youtube = await startFakeYoutube();
  const YOUTUBE_API_URL = youtube.url;
  [staff, withoutKey] = await Promise.all([
    startStaffApp({ YOUTUBE_API_URL, YOUTUBE_API_KEY: fakeYoutubeKey }),
    startStaffApp({ YOUTUBE_API_URL }),
  ]);
  for (let index = 0; index < 230; index++)
    youtube.videos.set(videoId(index), { title: `ক্লাস ${index}`, duration: "PT32M10S" });
  const ids = [...youtube.videos.keys()];
  youtube.playlists.set("PLlong", ids);
  youtube.playlists.set("PL120", ids.slice(0, 120));
  youtube.playlists.set("PLmixed", [videoId(2), "private0000", videoId(1), "deleted0000"]);
  youtube.playlists.set("PLempty", []);
});
afterAll(async () => {
  await staff?.close();
  await withoutKey?.close();
  await youtube?.close();
});
afterEach(() => {
  youtube.broken = undefined;
  youtube.calls = [];
});

// One person has 10 calls a minute, so every test brings its own.
const teacher = (app = staff) => app.person("teacher");
type Person = Awaited<ReturnType<typeof teacher>>;
const playlist = (who: Person, text: string) =>
  who.call("GET", `/staff/youtube/playlist?link=${encodeURIComponent(text)}`);
const video = (who: Person, text: string) =>
  who.call("GET", `/staff/youtube/video?link=${encodeURIComponent(text)}`);

describe("a playlist", () => {
  it("gives names and lengths in its own order, without private and deleted videos", async () => {
    expect((await playlist(await teacher(), link("PLmixed"))).data).toEqual({
      videos: [
        { videoId: videoId(2), title: "ক্লাস 2", durationSeconds: 1930 },
        { videoId: videoId(1), title: "ক্লাস 1", durationSeconds: 1930 },
      ],
      skipped: 2,
      hasMore: false,
    });
  });

  it("is read page by page, up to 200 videos", async () => {
    const who = await teacher();
    const middle = (await playlist(who, link("PL120"))).data as { videos: { videoId: string }[] };
    expect(middle.videos.map((one) => one.videoId)).toEqual(youtube.playlists.get("PL120"));
    expect(middle).toMatchObject({ skipped: 0, hasMore: false });

    youtube.calls = [];
    const long = (await playlist(who, link("PLlong"))).data as { videos: object[] };
    expect(long.videos).toHaveLength(200);
    expect(long).toMatchObject({ skipped: 0, hasMore: true });
    expect(youtube.calls).toHaveLength(8);
  });

  it("may be empty", async () => {
    expect(await playlist(await teacher(), link("PLempty"))).toMatchObject({
      status: 200,
      data: { videos: [], skipped: 0 },
    });
  });

  it("that does not exist is not found", async () => {
    expect(await playlist(await teacher(), link("PLnone"))).toMatchObject({
      status: 422,
      code: "YOUTUBE_NOT_FOUND",
    });
  });

  it.each([
    ["is private", 403, "playlistItemsNotAccessible"],
    ["has an impossible id", 400, "invalid"],
  ])("that %s is not found either", async (_, status, reason) => {
    youtube.broken = { status, body: JSON.stringify({ error: { errors: [{ reason }] } }) };
    expect((await playlist(await teacher(), link("PLmixed"))).code).toBe("YOUTUBE_NOT_FOUND");
  });
});

describe("one video", () => {
  it("gives its name and length", async () => {
    expect((await video(await teacher(), `https://youtu.be/${videoId(7)}`)).data).toEqual({
      videoId: videoId(7),
      title: "ক্লাস 7",
      durationSeconds: 1930,
    });
  });

  it("comes without a length when YouTube does not say one", async () => {
    youtube.videos.set("nolength000", { title: "ক" });
    expect((await video(await teacher(), "nolength000")).data).toMatchObject({
      durationSeconds: null,
    });
  });

  it("is not found when it is private", async () => {
    expect((await video(await teacher(), "private0000")).code).toBe("YOUTUBE_NOT_FOUND");
  });

  it.each([
    ["PT1H2M3S", 3723],
    ["PT45S", 45],
    ["P1DT0S", 86_400],
    ["P0D", null],
    ["PT0S", null],
    ["P2D", null],
    ["soon", null],
    [undefined, null],
  ])("says %s is %s seconds", (duration, length) => {
    expect(seconds(duration)).toBe(length);
  });
});

it("asks only YouTube, whatever the link says", async () => {
  const who = await teacher();
  for (const text of ["https://evil.test/playlist?list=PLmixed", youtube.url, "file:///etc/passwd"])
    expect(await playlist(who, text)).toMatchObject({ code: "VALIDATION", fields: ["link"] });
  expect(await video(who, `https://evil.test/${videoId(1)}`)).toMatchObject({ code: "VALIDATION" });
  expect(youtube.calls).toEqual([]);
});

it("never puts the key in an address", async () => {
  await playlist(await teacher(), link("PLmixed"));
  expect(youtube.calls.length).toBeGreaterThan(0);
  expect(youtube.calls.join()).not.toContain(fakeYoutubeKey);
});

describe("without YouTube", () => {
  it.each<[string, typeof youtube.broken]>([
    ["refuses the key", { status: 400, body: '{"error":{"errors":[{"reason":"badRequest"}]}}' }],
    ["drops the connection", "silent"],
    ["has no calls left today", { status: 403, body: '{"error":{"errors":[{"reason":"quotaExceeded"}]}}' }],
    ["answers with a page", { status: 200, body: "<html>" }],
    ["answers something else", { status: 200, body: '{"items":[{}]}' }],
    ["is broken", { status: 500, body: "{}" }],
  ])("says so when it %s, and the rest works", async (_, broken) => {
    youtube.broken = broken;
    const who = await teacher();
    expect(await playlist(who, link("PLmixed"))).toMatchObject({
      status: 503,
      code: "YOUTUBE_UNAVAILABLE",
    });
    expect((await video(who, videoId(1))).code).toBe("YOUTUBE_UNAVAILABLE");
    expect((await who.call("GET", "/staff/courses")).status).toBe(200);
  });

  it("starts and works without a key", async () => {
    const who = await teacher(withoutKey);
    expect((await playlist(who, link("PLmixed"))).code).toBe("YOUTUBE_UNAVAILABLE");
    expect((await who.call("GET", "/staff/courses")).status).toBe(200);
    expect(youtube.calls).toEqual([]);
  });
});

it("counts 10 calls a minute per person, both kinds together", async () => {
  const [first, second] = [await teacher(), await teacher()];
  for (let call = 0; call < 5; call++) {
    expect((await video(first, videoId(1))).status).toBe(200);
    expect((await playlist(first, link("PLempty"))).status).toBe(200);
  }
  expect((await video(first, videoId(1))).code).toBe("RATE_LIMITED");
  expect((await playlist(first, link("PLempty"))).code).toBe("RATE_LIMITED");
  // Someone behind the same address goes on.
  expect((await video(second, videoId(1))).status).toBe(200);
});
