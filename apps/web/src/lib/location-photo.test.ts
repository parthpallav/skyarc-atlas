import { describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_BYTES, preparePhoto } from "./location-photo";

const file = (mb: number, type = "image/jpeg") => new File([new Uint8Array(mb * 1024 * 1024)], "site", { type });
const jpeg = (mb: number) => new Blob([new Uint8Array(mb * 1024 * 1024)], { type: "image/jpeg" });

describe("preparePhoto", () => {
  it("sends a small photo as it is", async () => {
    const encode = vi.fn();
    const small = file(2);
    expect(await preparePhoto(small, encode)).toBe(small);
    expect(encode).not.toHaveBeenCalled();
  });
  it("shrinks a large photo, lowering quality until it fits", async () => {
    const encode = vi.fn().mockResolvedValueOnce(jpeg(5)).mockResolvedValueOnce(jpeg(2));
    const out = await preparePhoto(file(8), encode);
    expect(out.size).toBeLessThanOrEqual(MAX_PHOTO_BYTES);
    expect(encode).toHaveBeenCalledTimes(2);
  });
  it("says what to do when the browser cannot read a large photo", async () => {
    const encode = vi.fn().mockRejectedValue(new Error("decode"));
    await expect(preparePhoto(file(8, "image/heic"), encode)).rejects.toThrow("JPEG or PNG");
  });
});
