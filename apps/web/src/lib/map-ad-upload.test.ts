import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "@skyarc/api-client";

const calls: { path: string; bytes: number }[] = [];
const client = new ApiClient({ baseUrl: "http://api" });
function serve() {
  calls.length = 0;
  vi.stubGlobal("fetch", async (url: string, init: { body: Blob }) => {
    calls.push({ path: url.replace("http://api/api/v1", ""), bytes: init.body.size });
    return new Response(JSON.stringify({ data: {} }));
  });
}
afterEach(() => vi.unstubAllGlobals());
const video = (mb: number) => new Blob([new Uint8Array(mb * 1024 * 1024)], { type: "video/mp4" });

describe("uploading an ad file through a host that limits request size", () => {
  it("sends a small file in one request", async () => {
    serve();
    await client.putMapAdMedia("a1", video(3));
    expect(calls).toEqual([{ path: "/map-ads/a1/media", bytes: 3 * 1024 * 1024 }]);
  });
  it("sends a large file in pieces of 3 MB, in order", async () => {
    serve();
    await client.putMapAdMedia("a1", video(10));
    expect(calls.map((c) => c.path)).toEqual([0, 1, 2, 3].map((i) => `/map-ads/a1/media/part?index=${i}&count=4`));
    expect(calls.map((c) => c.bytes / 1024 / 1024)).toEqual([3, 3, 3, 1]);
  });
});
