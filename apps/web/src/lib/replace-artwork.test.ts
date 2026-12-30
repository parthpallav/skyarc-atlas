import { describe, expect, it, vi } from "vitest";
import { replaceArtwork } from "./replace-artwork";

const ad = { id: "old", screenId: "s1", slot: 2, brandName: "Mango", startsOn: "2027-01-01", endsOn: null, seconds: 15, fit: "fill" as const, poster: "data:old", mediaType: "video/mp4" };
const video = new File(["x"], "ad.mp4", { type: "video/mp4" });

function fakeApi() {
  const log: string[] = [];
  const step = (name: string) => vi.fn(async (..._args: unknown[]) => { log.push(name); return { data: { id: "new" } }; });
  return { log, removeMapAd: step("remove"), restoreMapAd: step("restore"), createMapAd: step("create"), putMapAdMedia: step("media") };
}

describe("replacing the artwork of a slot", () => {
  it("keeps the slot, dates and settings, and only changes the picture and file", async () => {
    const api = fakeApi();
    await replaceArtwork(api as never, ad, { poster: "data:new", media: video });
    expect(api.createMapAd).toHaveBeenCalledWith({ screenId: "s1", slot: 2, brandName: "Mango", startsOn: "2027-01-01", endsOn: null, seconds: 15, fit: "fill", poster: "data:new" });
    expect(api.log).toEqual(["remove", "create", "media"]);
  });
  it("puts the old artwork back if the new file cannot be uploaded", async () => {
    const api = fakeApi();
    api.putMapAdMedia.mockRejectedValueOnce(new Error("too slow"));
    await expect(replaceArtwork(api as never, ad, { poster: "data:new", media: video })).rejects.toThrow("too slow");
    expect(api.log).toEqual(["remove", "create", "remove", "restore"]);
  });
  it("can be undone", async () => {
    const api = fakeApi();
    const undo = await replaceArtwork(api as never, ad, { poster: "data:new" });
    api.log.length = 0;
    await undo();
    expect(api.log).toEqual(["remove", "restore"]);
  });
});
