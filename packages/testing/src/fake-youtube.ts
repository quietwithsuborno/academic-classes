import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

type Video = { title: string; duration?: string };

export const fakeYoutubeKey = "test-youtube-key";

/** A small copy of the two lists of the YouTube Data API. Videos that are not in `videos` are private. */
export async function startFakeYoutube() {
  const youtube = {
    url: "",
    videos: new Map<string, Video>(),
    playlists: new Map<string, string[]>(),
    /** Set to answer every call like this. "silent" drops the connection. */
    broken: undefined as undefined | "silent" | { status: number; body: string },
    /** The path and query of every call. */
    calls: [] as string[],
    async close() {
      server.close();
      server.closeAllConnections();
      await once(server, "close");
    },
  };

  const failure = (status: number, reason: string) => ({
    status,
    body: { error: { code: status, errors: [{ reason }] } },
  });

  function answer(path: string, query: URLSearchParams): { status: number; body: object } {
    const perCall = Number(query.get("maxResults"));
    if (perCall > 50) return failure(400, "invalidParameter");
    if (path === "/videos") {
      const ids = (query.get("id") ?? "").split(",");
      if (ids.length > 50) return failure(400, "invalidFilters");
      const items = ids.flatMap((id) => {
        const video = youtube.videos.get(id);
        if (!video) return [];
        const { title, duration } = video;
        return [{ id, snippet: { title }, contentDetails: { duration } }];
      });
      // Not in the order of the question.
      return { status: 200, body: { items: items.reverse() } };
    }
    const ids = youtube.playlists.get(query.get("playlistId") ?? "");
    if (!ids) return failure(404, "playlistNotFound");
    const start = Number(query.get("pageToken") ?? 0);
    const next = start + perCall;
    return {
      status: 200,
      body: {
        items: ids.slice(start, next).map((videoId) => ({ contentDetails: { videoId } })),
        ...(next < ids.length && { nextPageToken: String(next) }),
      },
    };
  }

  const server = createServer((request, response) => {
    youtube.calls.push(request.url ?? "");
    const { broken } = youtube;
    if (broken === "silent") {
      request.socket.destroy();
      return;
    }
    if (broken) {
      response.writeHead(broken.status).end(broken.body);
      return;
    }
    const { pathname, searchParams } = new URL(request.url ?? "/", youtube.url);
    const { status, body } =
      request.headers["x-goog-api-key"] === fakeYoutubeKey
        ? answer(pathname, searchParams)
        : failure(400, "badRequest");
    response
      .writeHead(status, { "content-type": "application/json" })
      .end(JSON.stringify(body));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  youtube.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return youtube;
}
