import { describe, expect, it } from "vitest";
import { encodeWithinLimit } from "./city3d-logo";

// A stand-in for canvas encoding: bigger pictures and higher quality give longer text.
const encoder = (supportsWebp: boolean) => (side: number, type: string, quality?: number) => {
  const actual = type === "image/webp" && !supportsWebp ? "image/png" : type;
  const weight = actual === "image/png" ? 3 : (quality ?? 1);
  return `data:${actual};base64,${"A".repeat(Math.round((side * side * weight) / 4))}`;
};

describe("encodeWithinLimit", () => {
  it("keeps a simple logo as PNG", () => {
    expect(encodeWithinLimit(encoder(true), 100, 90_000)).toMatch(/^data:image\/png/);
  });

  it("uses JPEG where the browser cannot write WebP (Safari)", () => {
    const url = encodeWithinLimit(encoder(false), 512, 90_000);
    expect(url).toMatch(/^data:image\/jpeg/);
    expect(url.length).toBeLessThanOrEqual(90_000);
  });

  it("shrinks a very detailed image until it fits, and does not give up", () => {
    expect(encodeWithinLimit(encoder(false), 512, 8_000).length).toBeLessThanOrEqual(8_000);
  });
});
