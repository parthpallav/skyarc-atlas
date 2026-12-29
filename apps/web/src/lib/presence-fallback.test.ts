import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "@skyarc/api-client";

const calls: string[] = [];
function serve(batchStatus: number) {
  calls.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url.replace("http://api/api/v1", ""));
    const status = url.endsWith("/locations/presence") ? batchStatus : 200;
    const body = status === 200 ? { data: {} } : { error: { message: "no" } };
    return new Response(JSON.stringify(body), { status });
  });
}
const client = new ApiClient({ baseUrl: "http://api" });
afterEach(() => vi.unstubAllGlobals());

describe("list heartbeat while the API is older than the web app", () => {
  it("falls back to one heartbeat per site, for a page of sites at most", async () => {
    serve(404);
    const ids = Array.from({ length: 20 }, (_, i) => `s${i}`);
    await client.touchLocationsPresence(ids, "list");
    expect(calls).toHaveLength(13);
    expect(calls[1]).toBe("/locations/s0/presence");
  });
  it("does not add requests when the server refuses for another reason", async () => {
    serve(429);
    await expect(client.touchLocationsPresence(["s1"], "list")).rejects.toThrow("no");
    expect(calls).toHaveLength(1);
  });
});
