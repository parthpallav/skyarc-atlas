import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClient } from "@skyarc/api-client";
import { PhotoView } from "@skyarc/shared";

afterEach(() => vi.unstubAllGlobals());

describe("the photo of a new location", () => {
  it("is labelled with a view the server accepts", async () => {
    let url = "";
    vi.stubGlobal("fetch", async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ data: {} }));
    });
    await new ApiClient({ baseUrl: "http://api" }).uploadLocationAssetDirect("loc", new Uint8Array(1), "image/jpeg");
    const view = new URL(url).searchParams.get("view");
    expect(Object.values(PhotoView)).toContain(view);
  });
});
